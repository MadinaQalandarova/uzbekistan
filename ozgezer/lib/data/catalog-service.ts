import { revalidateTag, unstable_cache } from "next/cache";

import type { CategoryRecord, PlaceRecord, RegionRecord } from "@/lib/data/catalog";
import {
  categories as staticCategories,
  places as staticPlaces,
  regions as staticRegions,
} from "@/lib/data/catalog";
import { assertSlug, validatePlaceInput, validateRegionInput } from "@/lib/admin-validation";
import { prisma } from "@/lib/prisma";
import { scorePlace, suggestCorrection } from "@/lib/search";

export type AdminPlaceRecord = PlaceRecord & {
  id: string;
  status: "DRAFT" | "PUBLISHED" | "ARCHIVED";
  published: boolean;
  phone: string;
  website: string;
  address: { uz: string; ru: string; en: string };
  howToGet: { uz: string; ru: string; en: string };
  reviewCount: number;
  viewCount: number;
};

export type PlaceFilters = {
  q?: string;
  region?: string;
  category?: string;
};

/* Katalog keshlari shu teg bilan belgilanadi — admin o'zgarishidan keyin darhol yangilanadi */
const CATALOG_CACHE_TAG = "catalog";

export function invalidateCatalog() {
  revalidateTag(CATALOG_CACHE_TAG, { expire: 0 });
}

function hasDatabaseConfig() {
  return Boolean(process.env.DATABASE_URL);
}

/**
 * DB xatolarini jim yutib yubormaslik uchun: statik fallback ishlatilsa ham
 * xato Vercel loglarida ko'rinadi, shunda Supabase muammosi sezilmay qolmaydi.
 */
function logDbError(scope: string, error: unknown) {
  console.error(`[catalog] ${scope} failed, falling back:`, error);
}

export function canManageCatalog() {
  return hasDatabaseConfig();
}

async function _getCategories(): Promise<CategoryRecord[]> {
  if (!hasDatabaseConfig()) {
    return staticCategories;
  }

  try {
    const records = await prisma.category.findMany({
      orderBy: { nameUz: "asc" },
    });

    return records.map((category) => {
      const fallback = staticCategories.find((item) => item.slug === category.slug);

      return {
        slug: category.slug,
        title: {
          uz: category.nameUz,
          ru: category.nameRu,
          en: category.nameEn,
        },
        description: fallback?.description ?? { uz: "", ru: "", en: "" },
        stat: fallback?.stat ?? "0",
      };
    });
  } catch (error) {
    logDbError("getCategories", error);
    return staticCategories;
  }
}

export const getCategories = unstable_cache(_getCategories, ["catalog-categories"], {
  revalidate: 60,
  tags: [CATALOG_CACHE_TAG],
});

async function _getRegions(): Promise<RegionRecord[]> {
  if (!hasDatabaseConfig()) {
    return staticRegions;
  }

  try {
    const records = await prisma.region.findMany({
      include: {
        places: {
          where: { published: true },
          orderBy: { viewCount: "desc" },
          take: 2,
        },
      },
      orderBy: { nameUz: "asc" },
    });

    return records.map((region) => {
      const fallback = staticRegions.find((item) => item.slug === region.slug);

      return {
        slug: region.slug,
        name: {
          uz: region.nameUz,
          ru: region.nameRu,
          en: region.nameEn,
        },
        summary: {
          uz: region.summaryUz ?? fallback?.summary.uz ?? "",
          ru: region.summaryRu ?? fallback?.summary.ru ?? "",
          en: region.summaryEn ?? fallback?.summary.en ?? "",
        },
        focus: {
          uz: region.focusUz ?? fallback?.focus.uz ?? "",
          ru: region.focusRu ?? fallback?.focus.ru ?? "",
          en: region.focusEn ?? fallback?.focus.en ?? "",
        },
        samplePlaces: region.samplePlaces || fallback?.samplePlaces || region.places.length,
        featuredPlaces:
          region.places.length > 0
            ? region.places.map((place) => ({
                slug: place.slug,
                title: {
                  uz: place.nameUz,
                  ru: place.nameRu,
                  en: place.nameEn,
                },
                type: {
                  uz: "Asosiy nuqta",
                  ru: "Ключевая точка",
                  en: "Key stop",
                },
              }))
            : fallback?.featuredPlaces ?? [],
        highlights: fallback?.highlights ?? [],
      };
    });
  } catch (error) {
    logDbError("getRegions", error);
    return staticRegions;
  }
}

export const getRegions = unstable_cache(_getRegions, ["catalog-regions"], {
  revalidate: 60,
  tags: [CATALOG_CACHE_TAG],
});

export async function getRegion(slug: string): Promise<RegionRecord | null> {
  const allRegions = await getRegions();
  return allRegions.find((region) => region.slug === slug) ?? null;
}

async function _getPlaces(filters: PlaceFilters = {}): Promise<PlaceRecord[]> {
  const hasQuery = Boolean(filters.q?.trim());

  if (!hasDatabaseConfig()) {
    const filtered = staticPlaces.filter((place) => filterPlace(place, filters));
    return hasQuery ? rankPlaces(filtered, filters.q!) : filtered;
  }

  try {
    /* Matn qidiruvi Prisma `contains` bilan emas, JS'da bajariladi —
       shunda imlo xatolari (buhoro → Buxoro) ham topiladi. */
    const records = await prisma.place.findMany({
      where: {
        published: true,
        ...(filters.region ? { region: { slug: filters.region } } : {}),
        ...(filters.category
          ? {
              categories: {
                some: {
                  category: {
                    slug: filters.category,
                  },
                },
              },
            }
          : {}),
      },
      include: {
        region: true,
        categories: {
          include: {
            category: true,
          },
        },
        photos: {
          select: { url: true },
          orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
        },
      },
      orderBy: [{ averageRating: "desc" }, { nameUz: "asc" }],
    });

    const mapped = records.map((place) => ({
      slug: place.slug,
      regionSlug: place.region.slug,
      regionName: {
        uz: place.region.nameUz,
        ru: place.region.nameRu,
        en: place.region.nameEn,
      },
      categorySlugs: place.categories.map((item) => item.category.slug),
      categoryTitles: place.categories.map((item) => ({
        uz: item.category.nameUz,
        ru: item.category.nameRu,
        en: item.category.nameEn,
      })),
      name: {
        uz: place.nameUz,
        ru: place.nameRu,
        en: place.nameEn,
      },
      description: {
        uz: place.descriptionUz,
        ru: place.descriptionRu,
        en: place.descriptionEn,
      },
      latitude: Number(place.latitude),
      longitude: Number(place.longitude),
      price: place.price ?? "",
      workingHours: place.workingHours ?? "",
      averageRating: Number(place.averageRating ?? 0),
      photos: place.photos.map((photo) => photo.url),
    }));

    if (!hasQuery) return mapped;

    return rankPlaces(mapped, filters.q!);
  } catch (error) {
    logDbError("getPlaces", error);
    const filtered = staticPlaces.filter((place) => filterPlace(place, filters));
    return hasQuery ? rankPlaces(filtered, filters.q!) : filtered;
  }
}

/**
 * Moslik balli bo'yicha saralash. Juda zaif (tasodifiy) mosliklar tashlab yuboriladi —
 * "buhoro" qidiruvida Buxoro joylari birinchi turadi, aloqasi yo'q joylar chiqmaydi.
 */
function rankPlaces(places: PlaceRecord[], query: string): PlaceRecord[] {
  const scored = places
    .map((place) => ({ place, score: scorePlace(place, query) }))
    .filter((item) => item.score > 0);

  if (scored.length === 0) return [];

  const maxScore = Math.max(...scored.map((item) => item.score));
  const threshold = maxScore >= 0.75 ? maxScore * 0.75 : 0.5;

  return scored
    .filter((item) => item.score >= threshold)
    .sort(
      (a, b) =>
        b.score - a.score || b.place.averageRating - a.place.averageRating,
    )
    .map((item) => item.place);
}

export const getPlaces = unstable_cache(
  _getPlaces,
  ["catalog-places-all"],
  { revalidate: 30, tags: [CATALOG_CACHE_TAG] },
);

/* Filtrlangan so'rovlar uchun — cache'siz, har doim yangi */
export async function getFilteredPlaces(filters: PlaceFilters): Promise<PlaceRecord[]> {
  return _getPlaces(filters);
}

export async function getPlace(slug: string): Promise<PlaceRecord | null> {
  const items = await getPlaces();
  return items.find((place) => place.slug === slug) ?? null;
}

export async function getRelatedPlaces(place: PlaceRecord): Promise<PlaceRecord[]> {
  const items = await getFilteredPlaces({
    region: place.regionSlug,
  });

  return items.filter((item) => item.slug !== place.slug).slice(0, 3);
}

/**
 * Qidiruv hech narsa topmasa — "bunday joy yo'q" o'rniga yaqin/o'xshash joylarni taklif qilamiz.
 * Yaqinlik mezoni: avval shu viloyat, keyin umumiy kategoriyalar, oxirida reyting.
 */
export async function getSimilarPlaces(
  filters: PlaceFilters,
  limit = 6,
): Promise<PlaceRecord[]> {
  const all = await getPlaces();

  const scored = all
    .map((place) => {
      let score = place.averageRating;
      if (filters.region && place.regionSlug === filters.region) score += 10;
      if (filters.category && place.categorySlugs.includes(filters.category)) score += 6;
      return { place, score };
    })
    .sort((a, b) => b.score - a.score);

  return scored.slice(0, limit).map((item) => item.place);
}

export type DashboardPlace = PlaceRecord & {
  viewCount: number;
  reviewCount: number;
};

export type DashboardData = {
  totalPlaces: number;
  totalViews: number;
  totalReviews: number;
  averageRating: number;
  /* Eng yaxshi joylar — reyting bo'yicha */
  bestPlaces: DashboardPlace[];
  /* Eng ko'p borilgan joylar — ko'rishlar soni bo'yicha */
  mostVisited: DashboardPlace[];
  /* Eng ko'p sharh olgan joylar — izohlar soni bo'yicha */
  bestReviewed: DashboardPlace[];
};

/**
 * Statik rejimda haqiqiy ko'rish/izoh soni yo'q.
 * Shuning uchun slug asosida barqaror (har safar bir xil) taxminiy ko'rsatkich yasaymiz —
 * reyting qancha yuqori bo'lsa, joy shuncha ommalashgan deb olinadi.
 * Bazaga ulanganda bu qiymatlar real `viewCount` / `reviewCount` bilan almashadi.
 */
function estimateCounters(place: PlaceRecord) {
  let hash = 0;
  for (let index = 0; index < place.slug.length; index += 1) {
    hash = (hash * 31 + place.slug.charCodeAt(index)) % 1009;
  }

  const reviewCount = 8 + (hash % 37) + Math.round(place.averageRating * 6);
  const viewCount = reviewCount * (34 + (hash % 23));

  return { reviewCount, viewCount };
}

async function _getDashboardData(): Promise<DashboardData> {
  const places = await getPlaces();

  /* Baza bo'lsa — real ko'rsatkichlarni olamiz (faqat kerakli ustunlar) */
  const counters = new Map<string, { viewCount: number; reviewCount: number }>();
  if (hasDatabaseConfig()) {
    try {
      const rows = await prisma.place.findMany({
        where: { published: true },
        select: { slug: true, viewCount: true, reviewCount: true },
      });
      for (const row of rows) {
        counters.set(row.slug, {
          viewCount: row.viewCount,
          reviewCount: row.reviewCount,
        });
      }
    } catch (error) {
      logDbError("getDashboardData", error);
      /* Baza javob bermasa — taxminiy ko'rsatkichlar bilan davom etamiz */
    }
  }

  const items: DashboardPlace[] = places.map((place) => {
    const estimate = estimateCounters(place);
    const real = counters.get(place.slug);

    return {
      ...place,
      viewCount: real?.viewCount ?? estimate.viewCount,
      reviewCount: real?.reviewCount ?? estimate.reviewCount,
    };
  });

  const totalViews = items.reduce((sum, place) => sum + place.viewCount, 0);
  const totalReviews = items.reduce((sum, place) => sum + place.reviewCount, 0);

  const rated = items.filter((place) => place.averageRating > 0);
  const averageRating =
    rated.length > 0
      ? Math.round(
          (rated.reduce((sum, place) => sum + place.averageRating, 0) / rated.length) * 10,
        ) / 10
      : 0;

  const byRating = [...items].sort(
    (a, b) => b.averageRating - a.averageRating || b.reviewCount - a.reviewCount,
  );
  const byViews = [...items].sort(
    (a, b) => b.viewCount - a.viewCount || b.averageRating - a.averageRating,
  );
  /* Sharhi yo'q joylar "eng yaxshi sharh olgan" ro'yxatiga tushmasligi kerak */
  const byReviews = items
    .filter((place) => place.reviewCount > 0)
    .sort(
      (a, b) => b.reviewCount - a.reviewCount || b.averageRating - a.averageRating,
    );

  return {
    totalPlaces: items.length,
    totalViews,
    totalReviews,
    averageRating,
    bestPlaces: byRating.slice(0, 6),
    mostVisited: byViews.slice(0, 6),
    bestReviewed: byReviews.slice(0, 6),
  };
}

export const getDashboardData = unstable_cache(
  _getDashboardData,
  ["catalog-dashboard"],
  { revalidate: 30, tags: [CATALOG_CACHE_TAG] },
);

export async function createRegion(input: {
  slug: string;
  nameUz: string;
  nameRu: string;
  nameEn: string;
  summaryUz: string;
  summaryRu: string;
  summaryEn: string;
  focusUz: string;
  focusRu: string;
  focusEn: string;
}) {
  assertSlug(input.slug);
  validateRegionInput(input);

  if (!hasDatabaseConfig()) {
    throw new Error("DATABASE_NOT_CONFIGURED");
  }

  return prisma.region.create({
    data: {
      slug: input.slug,
      nameUz: input.nameUz,
      nameRu: input.nameRu,
      nameEn: input.nameEn,
      summaryUz: input.summaryUz,
      summaryRu: input.summaryRu,
      summaryEn: input.summaryEn,
      focusUz: input.focusUz,
      focusRu: input.focusRu,
      focusEn: input.focusEn,
      samplePlaces: 0,
    },
  });
}

export async function deleteRegion(slug: string) {
  if (!hasDatabaseConfig()) {
    throw new Error("DATABASE_NOT_CONFIGURED");
  }

  const region = await prisma.region.findUnique({
    where: { slug },
    include: {
      places: {
        select: { id: true },
      },
    },
  });

  if (!region) {
    throw new Error("REGION_NOT_FOUND");
  }

  if (region.places.length > 0) {
    throw new Error("REGION_HAS_PLACES");
  }

  await prisma.region.delete({
    where: { slug },
  });
}

export async function getAllPlacesAdmin(): Promise<AdminPlaceRecord[]> {
  if (!hasDatabaseConfig()) {
    return staticPlaces.map((place) => ({
      ...place,
      id: place.slug,
      status: "PUBLISHED" as const,
      published: true,
      phone: "",
      website: "",
      address: { uz: "", ru: "", en: "" },
      howToGet: { uz: "", ru: "", en: "" },
      reviewCount: 0,
      viewCount: 0,
    }));
  }

  try {
    const records = await prisma.place.findMany({
      include: {
        region: true,
        categories: { include: { category: true } },
      },
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
    });

    return records.map((place) => ({
      id: place.id,
      slug: place.slug,
      status: place.status as "DRAFT" | "PUBLISHED" | "ARCHIVED",
      published: place.published,
      regionSlug: place.region.slug,
      regionName: {
        uz: place.region.nameUz,
        ru: place.region.nameRu,
        en: place.region.nameEn,
      },
      categorySlugs: place.categories.map((item) => item.category.slug),
      categoryTitles: place.categories.map((item) => ({
        uz: item.category.nameUz,
        ru: item.category.nameRu,
        en: item.category.nameEn,
      })),
      name: { uz: place.nameUz, ru: place.nameRu, en: place.nameEn },
      description: {
        uz: place.descriptionUz,
        ru: place.descriptionRu,
        en: place.descriptionEn,
      },
      latitude: Number(place.latitude),
      longitude: Number(place.longitude),
      price: place.price ?? "",
      workingHours: place.workingHours ?? "",
      phone: place.phone ?? "",
      website: place.website ?? "",
      address: {
        uz: place.addressUz ?? "",
        ru: place.addressRu ?? "",
        en: place.addressEn ?? "",
      },
      howToGet: {
        uz: place.howToGetUz ?? "",
        ru: place.howToGetRu ?? "",
        en: place.howToGetEn ?? "",
      },
      averageRating: Number(place.averageRating ?? 0),
      reviewCount: place.reviewCount,
      viewCount: place.viewCount,
    }));
  } catch (error) {
    logDbError("getAllPlacesAdmin", error);
    return [];
  }
}

export type CreatePlaceInput = {
  slug: string;
  regionSlug: string;
  categorySlugs: string[];
  nameUz: string;
  nameRu: string;
  nameEn: string;
  descriptionUz: string;
  descriptionRu: string;
  descriptionEn: string;
  latitude: number;
  longitude: number;
  price: string;
  workingHours: string;
  phone: string;
  website: string;
  addressUz: string;
  addressRu: string;
  addressEn: string;
  howToGetUz: string;
  howToGetRu: string;
  howToGetEn: string;
};

export async function createPlace(input: CreatePlaceInput) {
  assertSlug(input.slug);
  validatePlaceInput(input);

  if (!hasDatabaseConfig()) {
    throw new Error("DATABASE_NOT_CONFIGURED");
  }

  const region = await prisma.region.findUnique({ where: { slug: input.regionSlug } });
  if (!region) throw new Error("REGION_NOT_FOUND");

  const existing = await prisma.place.findUnique({ where: { slug: input.slug } });
  if (existing) throw new Error("SLUG_ALREADY_EXISTS");

  const categoryRecords = await prisma.category.findMany({
    where: { slug: { in: input.categorySlugs } },
    select: { id: true },
  });

  return prisma.place.create({
    data: {
      slug: input.slug,
      status: "DRAFT",
      published: false,
      nameUz: input.nameUz,
      nameRu: input.nameRu,
      nameEn: input.nameEn,
      descriptionUz: input.descriptionUz,
      descriptionRu: input.descriptionRu,
      descriptionEn: input.descriptionEn,
      latitude: input.latitude,
      longitude: input.longitude,
      price: input.price || null,
      workingHours: input.workingHours || null,
      phone: input.phone || null,
      website: input.website || null,
      addressUz: input.addressUz || null,
      addressRu: input.addressRu || null,
      addressEn: input.addressEn || null,
      howToGetUz: input.howToGetUz || null,
      howToGetRu: input.howToGetRu || null,
      howToGetEn: input.howToGetEn || null,
      regionId: region.id,
      categories: {
        create: categoryRecords.map((cat) => ({ categoryId: cat.id })),
      },
    },
  });
}

export type UpdatePlaceInput = Omit<CreatePlaceInput, "slug">;

export async function updatePlace(slug: string, input: UpdatePlaceInput) {
  validatePlaceInput(input);

  if (!hasDatabaseConfig()) {
    throw new Error("DATABASE_NOT_CONFIGURED");
  }

  const place = await prisma.place.findUnique({ where: { slug } });
  if (!place) throw new Error("PLACE_NOT_FOUND");

  const region = await prisma.region.findUnique({ where: { slug: input.regionSlug } });
  if (!region) throw new Error("REGION_NOT_FOUND");

  const categoryRecords = await prisma.category.findMany({
    where: { slug: { in: input.categorySlugs } },
    select: { id: true },
  });

  return prisma.place.update({
    where: { slug },
    data: {
      nameUz: input.nameUz,
      nameRu: input.nameRu,
      nameEn: input.nameEn,
      descriptionUz: input.descriptionUz,
      descriptionRu: input.descriptionRu,
      descriptionEn: input.descriptionEn,
      latitude: input.latitude,
      longitude: input.longitude,
      price: input.price || null,
      workingHours: input.workingHours || null,
      phone: input.phone || null,
      website: input.website || null,
      addressUz: input.addressUz || null,
      addressRu: input.addressRu || null,
      addressEn: input.addressEn || null,
      howToGetUz: input.howToGetUz || null,
      howToGetRu: input.howToGetRu || null,
      howToGetEn: input.howToGetEn || null,
      regionId: region.id,
      categories: {
        deleteMany: {},
        create: categoryRecords.map((cat) => ({ categoryId: cat.id })),
      },
    },
  });
}

export async function deletePlace(slug: string) {
  if (!hasDatabaseConfig()) {
    throw new Error("DATABASE_NOT_CONFIGURED");
  }

  const place = await prisma.place.findUnique({
    where: { slug },
    include: { reviews: { select: { id: true }, take: 1 } },
  });

  if (!place) throw new Error("PLACE_NOT_FOUND");
  if (place.reviews.length > 0) throw new Error("PLACE_HAS_REVIEWS");

  await prisma.place.delete({ where: { slug } });
}

export async function publishPlace(slug: string) {
  if (!hasDatabaseConfig()) {
    throw new Error("DATABASE_NOT_CONFIGURED");
  }

  const place = await prisma.place.findUnique({ where: { slug } });
  if (!place) throw new Error("PLACE_NOT_FOUND");

  return prisma.place.update({
    where: { slug },
    data: { status: "PUBLISHED", published: true },
  });
}

export async function unpublishPlace(slug: string) {
  if (!hasDatabaseConfig()) {
    throw new Error("DATABASE_NOT_CONFIGURED");
  }

  const place = await prisma.place.findUnique({ where: { slug } });
  if (!place) throw new Error("PLACE_NOT_FOUND");

  return prisma.place.update({
    where: { slug },
    data: { status: "DRAFT", published: false },
  });
}

// ─── Review funksiyalar ───────────────────────────────────────────────────────

export type ReviewRecord = {
  id: string;
  userId: string;
  rating: number;
  comment: string;
  wouldRecommend: boolean;
  userName: string | null;
  createdAt: string;
};

export type UserPlaceReview = {
  status: "PENDING" | "APPROVED" | "REJECTED";
  rating: number;
  createdAt: string;
};

/**
 * Foydalanuvchining shu joyga qoldirgan izohi (istalgan statusda).
 * Formani qayta ko'rsatmaslik uchun kerak — moderatsiyadagi izoh ham hisobga olinadi.
 */
export async function getUserPlaceReview(
  placeSlug: string,
  userId: string,
): Promise<UserPlaceReview | null> {
  if (!hasDatabaseConfig()) return null;

  try {
    const place = await prisma.place.findUnique({
      where: { slug: placeSlug },
      select: { id: true },
    });
    if (!place) return null;

    const review = await prisma.review.findUnique({
      where: { userId_placeId: { userId, placeId: place.id } },
      select: { status: true, rating: true, createdAt: true },
    });
    if (!review) return null;

    return {
      status: review.status as UserPlaceReview["status"],
      rating: review.rating,
      createdAt: review.createdAt.toISOString(),
    };
  } catch (error) {
    logDbError("getUserPlaceReview", error);
    return null;
  }
}

export async function getPlaceReviews(placeSlug: string): Promise<ReviewRecord[]> {  if (!hasDatabaseConfig()) return [];

  try {
    const place = await prisma.place.findUnique({
      where: { slug: placeSlug },
      select: { id: true },
    });
    if (!place) return [];

    const reviews = await prisma.review.findMany({
      where: { placeId: place.id, status: "APPROVED" },
      include: { user: { select: { id: true, name: true } } },
      orderBy: { createdAt: "desc" },
      take: 50,
    });

    return reviews.map((r) => ({
      id: r.id,
      userId: r.user.id,
      rating: r.rating,
      comment: r.comment,
      wouldRecommend: r.wouldRecommend,
      userName: r.user.name,
      createdAt: r.createdAt.toISOString(),
    }));
  } catch (error) {
    logDbError("getPlaceReviews", error);
    return [];
  }
}

export async function getUserSavedPlaces(userId: string): Promise<PlaceRecord[]> {
  if (!hasDatabaseConfig()) return [];

  try {
    const saved = await prisma.savedPlace.findMany({
      where: { userId },
      include: {
        place: {
          include: {
            region: true,
            categories: { include: { category: true } },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    return saved.map(({ place }) => ({
      slug: place.slug,
      regionSlug: place.region.slug,
      regionName: {
        uz: place.region.nameUz,
        ru: place.region.nameRu,
        en: place.region.nameEn,
      },
      categorySlugs: place.categories.map((c) => c.category.slug),
      categoryTitles: place.categories.map((c) => ({
        uz: c.category.nameUz,
        ru: c.category.nameRu,
        en: c.category.nameEn,
      })),
      name: { uz: place.nameUz, ru: place.nameRu, en: place.nameEn },
      description: {
        uz: place.descriptionUz,
        ru: place.descriptionRu,
        en: place.descriptionEn,
      },
      latitude: Number(place.latitude),
      longitude: Number(place.longitude),
      price: place.price ?? "",
      workingHours: place.workingHours ?? "",
      averageRating: Number(place.averageRating ?? 0),
    }));
  } catch (error) {
    logDbError("getUserSavedPlaces", error);
    return [];
  }
}

export async function isPlaceSavedByUser(
  placeSlug: string,
  userId: string,
): Promise<boolean> {
  if (!hasDatabaseConfig()) return false;
  try {
    const place = await prisma.place.findUnique({
      where: { slug: placeSlug },
      select: { id: true },
    });
    if (!place) return false;
    const saved = await prisma.savedPlace.findUnique({
      where: { userId_placeId: { userId, placeId: place.id } },
    });
    return !!saved;
  } catch (error) {
    logDbError("isPlaceSavedByUser", error);
    return false;
  }
}

// ─── Admin: Review moderatsiya ─────────────────────────────────────────────────

export type AdminReviewRecord = {
  id: string;
  rating: number;
  comment: string;
  wouldRecommend: boolean;
  status: "PENDING" | "APPROVED" | "REJECTED";
  userName: string | null;
  userEmail: string;
  placeName: string;
  placeSlug: string;
  createdAt: string;
};

export async function getPendingReviews(): Promise<AdminReviewRecord[]> {
  if (!hasDatabaseConfig()) return [];
  try {
    const reviews = await prisma.review.findMany({
      where: { status: "PENDING" },
      include: {
        user: { select: { name: true, email: true } },
        place: { select: { nameUz: true, slug: true } },
      },
      orderBy: { createdAt: "asc" },
    });
    return reviews.map((r) => ({
      id: r.id,
      rating: r.rating,
      comment: r.comment,
      wouldRecommend: r.wouldRecommend,
      status: r.status as "PENDING",
      userName: r.user.name,
      userEmail: r.user.email,
      placeName: r.place.nameUz,
      placeSlug: r.place.slug,
      createdAt: r.createdAt.toISOString(),
    }));
  } catch (error) {
    logDbError("getPendingReviews", error);
    return [];
  }
}

export async function moderateReview(reviewId: string, action: "APPROVED" | "REJECTED") {
  if (!hasDatabaseConfig()) throw new Error("DATABASE_NOT_CONFIGURED");

  const review = await prisma.review.update({
    where: { id: reviewId },
    data: { status: action },
    select: { placeId: true },
  });

  /* Har qanday moderatsiyadan keyin reytingni qayta hisoblaymiz —
     ilgari tasdiqlangan izoh rad etilsa ham o'rtacha baho to'g'rilanadi */
  const stats = await prisma.review.aggregate({
    where: { placeId: review.placeId, status: "APPROVED" },
    _avg: { rating: true },
    _count: { id: true },
  });
  await prisma.place.update({
    where: { id: review.placeId },
    data: {
      averageRating: stats._avg.rating ?? 0,
      reviewCount: stats._count.id,
    },
  });
}

function filterPlace(place: PlaceRecord, filters: PlaceFilters) {
  const matchesRegion = !filters.region || place.regionSlug === filters.region;
  const matchesCategory =
    !filters.category || place.categorySlugs.includes(filters.category);

  /* Viloyat yoki kategoriya nomi ham qidiruvda ishtirok etadi —
     masalan "Xiva" yoki "bozor" so'zlari joy topib beradi.
     scorePlace imlo xatolarini ham hisobga oladi (buhoro → Buxoro). */
  const matchesQuery = !filters.q?.trim() || scorePlace(place, filters.q) > 0;

  return matchesRegion && matchesCategory && matchesQuery;
}

/**
 * "Balki shuni izlagansiz?" taklifi uchun nomlar ro'yxati.
 * Aniq moslik bo'lsa null qaytadi.
 */
export function getQueryCorrection(
  locale: "uz" | "ru" | "en",
  query: string | undefined,
  places: PlaceRecord[],
  regionNames: string[],
  categoryNames: string[],
): string | null {
  if (!query?.trim()) return null;

  const labels = [
    ...new Set([
      ...places.map((place) => place.name[locale]),
      ...regionNames,
      ...categoryNames,
    ]),
  ];

  return suggestCorrection(labels, query);
}

// ─── Joy rasmlari (admin) ─────────────────────────────────────────────────────

export type AdminPhotoRecord = {
  id: string;
  url: string;
  altText: string;
  sortOrder: number;
};

export async function getPlacePhotosAdmin(slug: string): Promise<AdminPhotoRecord[]> {
  if (!hasDatabaseConfig()) return [];

  try {
    const photos = await prisma.photo.findMany({
      where: { place: { slug } },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    });
    return photos.map((photo) => ({
      id: photo.id,
      url: photo.url,
      altText: photo.altText ?? "",
      sortOrder: photo.sortOrder,
    }));
  } catch (error) {
    logDbError("getPlacePhotosAdmin", error);
    return [];
  }
}

export async function addPlacePhoto(slug: string, url: string, altText: string) {
  if (!hasDatabaseConfig()) throw new Error("DATABASE_NOT_CONFIGURED");

  const place = await prisma.place.findUnique({ where: { slug }, select: { id: true } });
  if (!place) throw new Error("PLACE_NOT_FOUND");

  const last = await prisma.photo.aggregate({
    where: { placeId: place.id },
    _max: { sortOrder: true },
  });

  return prisma.photo.create({
    data: {
      placeId: place.id,
      url,
      altText: altText || null,
      sortOrder: (last._max.sortOrder ?? -1) + 1,
    },
  });
}

/* Rasmni birinchi (muqova) qilib qo'yish */
export async function makePlacePhotoCover(photoId: string) {
  if (!hasDatabaseConfig()) throw new Error("DATABASE_NOT_CONFIGURED");

  const photo = await prisma.photo.findUnique({ where: { id: photoId } });
  if (!photo) throw new Error("PHOTO_NOT_FOUND");

  const first = await prisma.photo.aggregate({
    where: { placeId: photo.placeId },
    _min: { sortOrder: true },
  });

  await prisma.photo.update({
    where: { id: photoId },
    data: { sortOrder: (first._min.sortOrder ?? 0) - 1 },
  });
}

export async function deletePlacePhoto(photoId: string): Promise<string> {
  if (!hasDatabaseConfig()) throw new Error("DATABASE_NOT_CONFIGURED");

  const photo = await prisma.photo.findUnique({ where: { id: photoId } });
  if (!photo) throw new Error("PHOTO_NOT_FOUND");

  await prisma.photo.delete({ where: { id: photoId } });
  return photo.url;
}
