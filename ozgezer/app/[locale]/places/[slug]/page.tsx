import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  Bookmark,
  BookmarkCheck,
  Star,
  ThumbsUp,
  ThumbsDown,
  MapPin,
  User,
} from "lucide-react";

import { PlaceCard } from "@/components/place-card";
import { PlaceGallery } from "@/components/place-gallery";
import { PlaceMap } from "@/components/place-map";
import { ReviewForm } from "@/components/review-form";
import { TaxiButton } from "@/components/taxi-button";
import { ViewTracker } from "@/components/view-tracker";
import {
  getPlace,
  getPlaceReviews,
  getRelatedPlaces,
  getUserPlaceReview,
  isPlaceSavedByUser,
} from "@/lib/data/catalog-service";
import { getMessages, isLocale, locales } from "@/lib/i18n";
import { PLACE_STORIES, PLACE_PANORAMAS, getPlaceGallery, getPlaceImage } from "@/lib/place-stories";
import { USER_SESSION_COOKIE, readUserSession } from "@/lib/user-auth";
import { VirtualTour } from "@/components/virtual-tour-loader";
import { SITE_URL, localeAlternates } from "@/lib/seo";

type PlaceDetailPageProps = {
  params: Promise<{ locale: string; slug: string }>;
  searchParams: Promise<{ reviewed?: string; error?: string }>;
};

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}): Promise<Metadata> {
  const { locale, slug } = await params;
  const { getPlace } = await import("@/lib/data/catalog-service");
  const place = await getPlace(slug);
  if (!place) return {};
  const name = place.name[locale as "uz" | "ru" | "en"] ?? place.name.uz;
  const desc = place.description[locale as "uz" | "ru" | "en"] ?? place.description.uz;
  const image = getPlaceImage(place);
  return {
    alternates: localeAlternates(locale, `/places/${slug}`),
    title: name,
    description: desc,
    openGraph: {
      title: name,
      description: desc,
      type: "article",
      ...(image ? { images: [{ url: image, width: 1200, height: 630, alt: name }] } : {}),
    },
    twitter: { card: "summary_large_image", title: name, description: desc, ...(image ? { images: [image] } : {}) },
  };
}

export default async function PlaceDetailPage({ params, searchParams }: PlaceDetailPageProps) {
  const { locale, slug } = await params;
  const query = await searchParams;

  if (!isLocale(locale)) notFound();

  const place = await getPlace(slug);
  if (!place) notFound();

  const cookieStore = await cookies();
  const session = readUserSession(cookieStore.get(USER_SESSION_COOKIE)?.value);

  const [relatedPlaces, reviews, isSaved, userReview] = await Promise.all([
    getRelatedPlaces(place),
    getPlaceReviews(slug),
    session ? isPlaceSavedByUser(slug, session.userId) : Promise.resolve(false),
    session ? getUserPlaceReview(slug, session.userId) : Promise.resolve(null),
  ]);

  /* Moderatsiyadagi izoh ham "yozilgan" hisoblanadi — forma qayta ko'rinmaydi */
  const reviewStatus =
    userReview?.status ?? (query.reviewed ? ("PENDING" as const) : null);

  const messages = getMessages(locale);

  const recommendCount = reviews.filter((r) => r.wouldRecommend).length;
  const recommendPct = reviews.length > 0 ? Math.round((recommendCount / reviews.length) * 100) : null;

  const story = PLACE_STORIES[slug] ?? null;
  const galleryImages = getPlaceGallery(place);
  const panoramas = (PLACE_PANORAMAS[slug] ?? []).map((p) => ({
    src: p.src,
    title: p.label[locale as "uz" | "ru" | "en"] ?? p.label.uz,
  }));

  /* ── Inline translations for strings not yet in i18n.ts ── */
  const t = {
    save:            { uz: "Saqlash",              ru: "Сохранить",         en: "Save"              }[locale],
    saved:           { uz: "Saqlangan",             ru: "Сохранено",         en: "Saved"             }[locale],
    reviewedToast:   { uz: "Izohingiz moderatsiyaga yuborildi. Rahmat!", ru: "Ваш отзыв отправлен на модерацию. Спасибо!", en: "Your review was sent for moderation. Thank you!" }[locale],
    alreadyReviewed: { uz: "Siz bu joyga allaqachon izoh qo'shgansiz.", ru: "Вы уже оставили отзыв на это место.", en: "You have already reviewed this place." }[locale],
    mapLabel:        { uz: "Xarita",               ru: "Карта",               en: "Map"               }[locale],
    virtualTour:     { uz: "Virtual sayohat · 3D",  ru: "Виртуальный тур · 3D",  en: "Virtual tour · 3D"  }[locale],
    dragHint:        { uz: "Barmoq yoki sichqon bilan aylantiring", ru: "Вращайте пальцем или мышью", en: "Drag to look around" }[locale],
    reviewsLabel:    { uz: "Izohlar",              ru: "Отзывы",            en: "Reviews"           }[locale],
    notRated:        { uz: "Hali baholanmagan",    ru: "Пока нет оценок",   en: "Not yet rated"     }[locale],
    reviews:         { uz: "ta izoh",              ru: "отзывов",           en: "reviews"           }[locale],
    recommend:       { uz: "Tavsiya",              ru: "Рекомендуют",       en: "Recommend"         }[locale],
    recommends:      { uz: "Tavsiya qiladi",       ru: "Рекомендует",       en: "Recommends"        }[locale],
    notRecommend:    { uz: "Tavsiya etmaydi",      ru: "Не рекомендует",    en: "Doesn't recommend" }[locale],
    anonymous:       { uz: "Anonim",               ru: "Аноним",            en: "Anonymous"         }[locale],
    detailedInfo:    { uz: "Batafsil ma'lumot",    ru: "Подробная информация", en: "Detailed info"  }[locale],
    errorRateLimited:     { uz: "Bir soatda juda ko'p izoh yozdingiz. Iltimos, birozdan so'ng qayta urinib ko'ring.", ru: "Вы написали слишком много отзывов за час. Попробуйте позже.", en: "You have posted too many reviews in an hour. Please try again later." }[locale],
    errorInvalidReview:   { uz: "Izoh ma'lumotlari to'liq emas.", ru: "Данные отзыва заполнены не полностью.", en: "Review details are incomplete." }[locale],
    errorCommentTooLong:  { uz: "Izoh juda uzun (1000 belgidan oshmasin).", ru: "Отзыв слишком длинный (не более 1000 символов).", en: "Review is too long (max 1000 characters)." }[locale],
    errorDbNotConfigured: { uz: "Ma'lumotlar bazasi hozircha sozlanmagan.", ru: "База данных пока не настроена.", en: "The database is not configured yet." }[locale],
    errorPlaceNotFound:   { uz: "Joy topilmadi.", ru: "Место не найдено.", en: "Place not found." }[locale],
    errorUnknown:         { uz: "Kutilmagan xatolik yuz berdi.", ru: "Произошла непредвиденная ошибка.", en: "An unexpected error occurred." }[locale],
  };

  const reviewError = query.error
    ? {
        ALREADY_REVIEWED: t.alreadyReviewed,
        RATE_LIMITED: t.errorRateLimited,
        INVALID_REVIEW: t.errorInvalidReview,
        COMMENT_TOO_LONG: t.errorCommentTooLong,
        DB_NOT_CONFIGURED: t.errorDbNotConfigured,
        PLACE_NOT_FOUND: t.errorPlaceNotFound,
      }[query.error] ?? t.errorUnknown
    : null;

  /* Qidiruv tizimlari uchun tuzilgan ma'lumot (schema.org TouristAttraction) */
  const lang = locale as "uz" | "ru" | "en";
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "TouristAttraction",
    name: place.name[lang],
    description: place.description[lang],
    url: `${SITE_URL}/${locale}/places/${slug}`,
    ...(galleryImages.length > 0
      ? {
          image: galleryImages.map((src) => (src.startsWith("/") ? `${SITE_URL}${src}` : src)),
        }
      : {}),
    geo: {
      "@type": "GeoCoordinates",
      latitude: place.latitude,
      longitude: place.longitude,
    },
    address: {
      "@type": "PostalAddress",
      addressRegion: place.regionName[lang],
      addressCountry: "UZ",
    },
    ...(reviews.length > 0 && place.averageRating > 0
      ? {
          aggregateRating: {
            "@type": "AggregateRating",
            ratingValue: place.averageRating.toFixed(1),
            reviewCount: reviews.length,
            bestRating: 5,
            worstRating: 1,
          },
        }
      : {}),
  };

  return (
    <div className="py-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
      <ViewTracker slug={slug} />

      {/* ── Top bar ── */}
      <section className="container-shell pb-6">
        <div className="flex items-center justify-between gap-4">
          <Link
            href={`/${locale}/explore`}
            className="inline-flex items-center gap-2 rounded-full border border-[var(--color-ink)]/10 px-4 py-2 text-sm font-semibold text-[var(--color-ink)] transition hover:border-[var(--color-sky)] hover:text-[var(--color-sky-text)]"
          >
            <ArrowLeft size={14} strokeWidth={2.2} />
            {messages.place.backToExplore}
          </Link>

          {session && (
            <form action="/api/places/save" method="post">
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="placeSlug" value={slug} />
              <button
                type="submit"
                aria-label={isSaved ? t.saved : t.save}
                className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold transition ${
                  isSaved
                    ? "border-[var(--color-gold)] bg-amber-50 text-[var(--color-gold-text)]"
                    : "border-[var(--color-ink)]/10 text-[var(--color-ink)]/60 hover:border-[var(--color-gold)] hover:text-[var(--color-gold-text)]"
                }`}
              >
                {isSaved ? (
                  <BookmarkCheck size={14} strokeWidth={2} />
                ) : (
                  <Bookmark size={14} strokeWidth={2} />
                )}
                {isSaved ? t.saved : t.save}
              </button>
            </form>
          )}
        </div>
      </section>

      {/* ── Toast messages ── */}
      {query.reviewed && (
        <section className="container-shell pb-2">
          <div className="rounded-[1.5rem] border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700">
            {t.reviewedToast}
          </div>
        </section>
      )}
      {query.error && reviewError && (
        <section className="container-shell pb-2">
          <div className={`rounded-[1.5rem] border p-4 text-sm ${
            query.error === "ALREADY_REVIEWED"
              ? "border-amber-200 bg-amber-50 text-amber-700"
              : "border-red-200 bg-red-50 text-red-700"
          }`}>
            {reviewError}
          </div>
        </section>
      )}

      {/* ── Main grid ── */}
      <section className="container-shell pb-6 sm:pb-10">
        <div className="grid gap-4 sm:gap-6 lg:grid-cols-[1.05fr_0.95fr]">
          {/* Left column: hero gallery + map */}
          <article className="section-card overflow-hidden rounded-[2rem]">
            {/* Hero gallery */}
            <PlaceGallery
              images={galleryImages}
              alt={place.name[locale]}
              locale={locale}
              chips={
                <div className="flex flex-wrap gap-2">
                  {place.categoryTitles.map((category) => (
                    <span
                      key={`${place.slug}-${category[locale]}`}
                      className="rounded-full bg-black/40 px-3 py-1 text-xs font-semibold text-white ring-1 ring-white/25 backdrop-blur-sm"
                    >
                      {category[locale]}
                    </span>
                  ))}
                </div>
              }
            />

            <div className="space-y-4 p-6">
              <div className="flex items-center gap-2 text-sm text-[var(--color-teal)]">
                <MapPin size={13} strokeWidth={2} />
                <span className="uppercase tracking-[0.24em]">{place.regionName[locale]}</span>
              </div>
              <h1 className="display-title text-3xl font-semibold leading-snug text-[var(--color-ink)] md:text-4xl">
                {place.name[locale]}
              </h1>
              {story && (
                <blockquote className="border-l-2 border-[var(--color-sky)]/40 pl-4">
                  <p className="font-serif text-base italic leading-7 text-[var(--color-ink)]/55">
                    &ldquo;{story.quote[locale as "uz" | "ru" | "en"] ?? story.quote.uz}&rdquo;
                  </p>
                </blockquote>
              )}
              <p className="text-sm leading-7 text-[var(--color-ink)]/65">{place.description[locale]}</p>

              <div className="border-t border-[var(--color-ink)]/6 pt-5">
                <p className="mb-3 text-xs font-semibold uppercase tracking-[0.2em] text-[var(--color-ink)]/40">
                  {t.mapLabel}
                </p>
                <PlaceMap
                  latitude={place.latitude}
                  longitude={place.longitude}
                  placeName={place.name[locale]}
                />
              </div>

              {panoramas.length > 0 && (
                <div className="border-t border-[var(--color-ink)]/6 pt-5">
                  <p className="mb-3 text-xs font-semibold uppercase tracking-[0.2em] text-[var(--color-ink)]/40">
                    {t.virtualTour}
                  </p>
                  <VirtualTour scenes={panoramas} hint={t.dragHint} />
                </div>
              )}

              <TaxiButton
                locale={locale}
                latitude={place.latitude}
                longitude={place.longitude}
                placeName={place.name[locale]}
              />
            </div>
          </article>

          {/* Right column: info + review form */}
          <div className="space-y-4">
            <article className="section-card rounded-[1.75rem] p-6">
              <p className="text-xs font-semibold uppercase tracking-[0.28em] text-[var(--color-gold-text)]">
                {messages.place.practicalInfo}
              </p>
              <div className="mt-4 grid gap-3">
                <InfoRow label={messages.place.regionLabel} value={place.regionName[locale]} />
                <InfoRow
                  label={messages.place.categoryLabel}
                  value={place.categoryTitles.map((item) => item[locale]).join(", ")}
                />
                {place.price && <InfoRow label={messages.place.priceLabel} value={place.price} />}
                {place.workingHours && (
                  <InfoRow label={messages.place.hoursLabel} value={place.workingHours} />
                )}
                <InfoRow
                  label={messages.place.ratingLabel}
                  value={
                    reviews.length > 0
                      ? `${place.averageRating.toFixed(1)} / 5 · ${reviews.length} ${t.reviews}`
                      : t.notRated
                  }
                />
                {recommendPct !== null && (
                  <InfoRow
                    label={t.recommend!}
                    value={`${recommendPct}% (${recommendCount}/${reviews.length})`}
                  />
                )}
              </div>
            </article>

            <ReviewForm
              locale={locale}
              placeSlug={slug}
              isLoggedIn={!!session}
              reviewStatus={reviewStatus}
            />
          </div>
        </div>
      </section>

      {/* ── Reviews ── */}
      {reviews.length > 0 && (
        <section className="container-shell pb-10">
          <p className="text-xs font-semibold uppercase tracking-[0.28em] text-[var(--color-sky-text)]">
            {t.reviewsLabel} ({reviews.length})
          </p>
          <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {reviews.map((review) => (
              <div key={review.id} className="section-card rounded-[1.5rem] p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-[var(--color-mist)]">
                      <User size={14} strokeWidth={2} className="text-[var(--color-ink)]/40" />
                    </div>
                    <p className="text-sm font-semibold text-[var(--color-ink)]">
                      {review.userName ?? t.anonymous}
                    </p>
                  </div>
                  {/* Star rating */}
                  <div className="flex flex-shrink-0 gap-0.5">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <Star
                        key={i}
                        size={12}
                        strokeWidth={0}
                        fill="currentColor"
                        className={i < review.rating ? "text-[var(--color-rating)]" : "text-[var(--color-ink)]/15"}
                      />
                    ))}
                  </div>
                </div>

                {/* Recommend badge */}
                <div className="mt-3 inline-flex items-center gap-1.5">
                  {review.wouldRecommend ? (
                    <span className="flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-600 ring-1 ring-emerald-200">
                      <ThumbsUp size={10} strokeWidth={2.5} />
                      {t.recommends}
                    </span>
                  ) : (
                    <span className="flex items-center gap-1 rounded-full bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-500 ring-1 ring-red-200">
                      <ThumbsDown size={10} strokeWidth={2.5} />
                      {t.notRecommend}
                    </span>
                  )}
                </div>

                <p className="mt-3 text-sm leading-6 text-[var(--color-ink)]/65">{review.comment}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* ── Rich content — faqat story mavjud joylar uchun ── */}
      {story && (
        <section className="container-shell pb-10">
          <div className="section-card rounded-[2rem] overflow-hidden">
            {/* Section header */}
            <div className="border-b border-[var(--color-ink)]/6 px-6 py-5 md:px-8">
              <p className="text-xs font-semibold uppercase tracking-[0.28em] text-[var(--color-gold-text)]">
                {t.detailedInfo}
              </p>
              <h2 className="display-title mt-1 text-xl font-semibold text-[var(--color-ink)] md:text-2xl">
                🏛️ {place.name[locale]}: {story.heroTitle[locale]}
              </h2>
            </div>

            <div className="divide-y divide-black/5">
              {story.sections.map((section) => (
                <div key={section.heading} className="px-6 py-6 md:px-8">
                  <h3 className="mb-5 flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.2em] text-[var(--color-sky-text)]">
                    <span>{section.emoji}</span>
                    <span>{section.heading}</span>
                  </h3>
                  <div className="grid gap-4 md:grid-cols-2">
                    {section.facts.map((fact) => (
                      <div
                        key={fact.title}
                        className="rounded-[1.25rem] bg-[var(--color-mist)] p-5"
                      >
                        <div className="mb-2 flex items-start gap-2">
                          <span className="mt-0.5 flex h-2 w-2 flex-shrink-0 rounded-full bg-[var(--color-sky)]" />
                          <p className="text-sm font-semibold text-[var(--color-ink)]">
                            {fact.title}
                          </p>
                        </div>
                        <p className="pl-4 text-sm leading-7 text-[var(--color-ink)]/65">{fact.body}</p>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ── Related places ── */}
      {relatedPlaces.length > 0 && (
        <section className="container-shell pb-14">
          <p className="text-xs font-semibold uppercase tracking-[0.28em] text-[var(--color-sky-text)]">
            {messages.place.relatedPlaces}
          </p>
          <div className="mt-4 grid gap-4 lg:grid-cols-3">
            {relatedPlaces.map((relatedPlace) => (
              <PlaceCard
                key={relatedPlace.slug}
                locale={locale}
                place={relatedPlace}
                ctaLabel={messages.explore.openDetails}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[1.25rem] bg-[var(--color-mist)] p-4">
      <p className="text-xs uppercase tracking-[0.24em] text-[var(--color-ink)]/45">{label}</p>
      <p className="mt-2 break-words text-sm font-semibold text-[var(--color-ink)]">{value}</p>
    </div>
  );
}

export async function generateStaticParams() {
  const { getPlaces } = await import("@/lib/data/catalog-service");
  const places = await getPlaces();
  return locales.flatMap((locale) => places.map((place) => ({ locale, slug: place.slug })));
}
