/**
 * Admin formalaridan kelgan ma'lumotlarni server tomonida tekshirish.
 * Xato bo'lsa, admin sahifasi ko'rsatadigan KOD bilan Error tashlanadi.
 */

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const LIMITS = {
  slug: 80,
  name: 160,
  description: 5000,
  short: 300,
  text: 2000,
} as const;

function fail(code: string): never {
  throw new Error(code);
}

export function assertSlug(slug: string) {
  if (!slug || slug.length > LIMITS.slug || !SLUG_RE.test(slug)) fail("INVALID_SLUG");
}

function assertRequired(values: string[], max: number) {
  for (const value of values) {
    if (!value) fail("MISSING_REQUIRED_FIELDS");
    if (value.length > max) fail("FIELD_TOO_LONG");
  }
}

function assertOptional(values: string[], max: number) {
  for (const value of values) {
    if (value.length > max) fail("FIELD_TOO_LONG");
  }
}

export function isHttpUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

export type PlaceFormInput = {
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
  categorySlugs: string[];
};

export function validatePlaceInput(input: PlaceFormInput) {
  assertRequired([input.nameUz, input.nameRu, input.nameEn], LIMITS.name);
  assertRequired(
    [input.descriptionUz, input.descriptionRu, input.descriptionEn],
    LIMITS.description,
  );

  if (
    !Number.isFinite(input.latitude) ||
    !Number.isFinite(input.longitude) ||
    Math.abs(input.latitude) > 90 ||
    Math.abs(input.longitude) > 180 ||
    (input.latitude === 0 && input.longitude === 0)
  ) {
    fail("INVALID_COORDINATES");
  }

  assertOptional([input.price, input.workingHours, input.phone], LIMITS.short);
  assertOptional([input.addressUz, input.addressRu, input.addressEn], LIMITS.short);
  assertOptional([input.howToGetUz, input.howToGetRu, input.howToGetEn], LIMITS.text);

  if (input.website && (input.website.length > LIMITS.short || !isHttpUrl(input.website))) {
    fail("INVALID_WEBSITE");
  }

  for (const slug of input.categorySlugs) assertSlug(slug);
}

export type RegionFormInput = {
  nameUz: string;
  nameRu: string;
  nameEn: string;
  summaryUz: string;
  summaryRu: string;
  summaryEn: string;
  focusUz: string;
  focusRu: string;
  focusEn: string;
};

export function validateRegionInput(input: RegionFormInput) {
  assertRequired([input.nameUz, input.nameRu, input.nameEn], LIMITS.name);
  assertOptional(
    [input.summaryUz, input.summaryRu, input.summaryEn, input.focusUz, input.focusRu, input.focusEn],
    LIMITS.text,
  );
}

/* Admin sahifalarida ko'rsatiladigan xato matnlari (barcha kodlar bir joyda) */
const ADMIN_ERROR_MESSAGES: Record<string, string> = {
  DATABASE_NOT_CONFIGURED: "DB ulanmagan.",
  REGION_NOT_FOUND: "Ko'rsatilgan region topilmadi.",
  REGION_HAS_PLACES: "Bu region ichida joylar bor, avval o'sha joylarni olib tashlash kerak.",
  SLUG_ALREADY_EXISTS: "Bu slug allaqachon mavjud. Boshqa slug tanlang.",
  PLACE_NOT_FOUND: "Joy topilmadi.",
  PLACE_HAS_REVIEWS: "Bu joyda izohlar bor, o'chirish mumkin emas.",
  INVALID_SLUG: "Slug faqat kichik lotin harflari, raqamlar va chiziqchadan iborat bo'lishi kerak (masalan: registon-maydoni).",
  MISSING_REQUIRED_FIELDS: "Nom va tavsif uch tilda ham to'ldirilishi shart.",
  FIELD_TOO_LONG: "Ba'zi maydonlar juda uzun.",
  INVALID_COORDINATES: "Koordinatalar noto'g'ri (kenglik -90..90, uzunlik -180..180).",
  INVALID_WEBSITE: "Veb-sayt manzili http:// yoki https:// bilan boshlanishi kerak.",
  INVALID_IMAGE_URL: "Rasm manzili https://... yoki /places/... ko'rinishida bo'lishi kerak.",
  INVALID_IMAGE_TYPE: "Faqat JPG, PNG, WEBP yoki AVIF rasm yuklash mumkin.",
  IMAGE_TOO_LARGE: "Rasm hajmi 4 MB dan oshmasligi kerak.",
  NO_IMAGE: "Rasm fayli yoki manzilini kiriting.",
  STORAGE_NOT_CONFIGURED: "Fayl yuklash sozlanmagan (SUPABASE_URL va SUPABASE_SERVICE_ROLE_KEY kerak). Hozircha rasm manzilini kiriting.",
  UPLOAD_FAILED: "Rasmni yuklab bo'lmadi. Keyinroq qayta urinib ko'ring.",
  PHOTO_NOT_FOUND: "Rasm topilmadi.",
};

export function adminErrorMessage(code: string) {
  return ADMIN_ERROR_MESSAGES[code] ?? "Kutilmagan xatolik yuz berdi.";
}
