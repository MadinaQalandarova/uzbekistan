import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Search, SlidersHorizontal, X } from "lucide-react";

import { PlaceCard } from "@/components/place-card";
import {
  getCategories,
  getFilteredPlaces,
  getQueryCorrection,
  getRegions,
  getSimilarPlaces,
  type PlaceFilters,
} from "@/lib/data/catalog-service";
import { getMessages, isLocale } from "@/lib/i18n";
import { localeAlternates } from "@/lib/seo";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const titles: Record<string, string> = {
    uz: "Joylarni izlash",
    ru: "Поиск мест",
    en: "Explore Places",
  };
  return {
    alternates: localeAlternates(locale, "/explore"),
    title: titles[locale] ?? titles.uz,
  };
}

type ExplorePageProps = {
  params: Promise<{ locale: string }>;
  /* Next.js takroriy parametrlarni massiv qilib beradi — masalan ?q=a&q=b */
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

/* Parametrni xavfsiz satrga aylantirish — massiv bo'lsa birinchi qiymat olinadi */
function readParam(value: string | string[] | undefined): string | undefined {
  const raw = Array.isArray(value) ? value.at(0) : value;
  const trimmed = raw?.trim();
  return trimmed || undefined;
}

export default async function ExplorePage({ params, searchParams }: ExplorePageProps) {
  const { locale } = await params;
  const query = await searchParams;

  if (!isLocale(locale)) {
    notFound();
  }

  const filters: PlaceFilters = {
    q: readParam(query.q),
    region: readParam(query.region),
    category: readParam(query.category),
  };

  const messages = getMessages(locale);
  const [places, regions, categories] = await Promise.all([
    getFilteredPlaces(filters),
    getRegions(),
    getCategories(),
  ]);

  const activeRegion = regions.find((r) => r.slug === filters.region);
  const activeCategory = categories.find((c) => c.slug === filters.category);
  const hasFilters = !!(filters.q || filters.region || filters.category);

  /* Hech narsa topilmasa — bo'sh sahifa o'rniga yaqin/o'xshash joylarni ko'rsatamiz */
  const suggestions =
    places.length === 0 && hasFilters ? await getSimilarPlaces(filters, 6) : [];

  /* Imlo xatosi bo'lsa — "buhoro" → "Buxoro" taklifi */
  const correction = getQueryCorrection(
    locale,
    filters.q,
    places.length > 0 ? places : suggestions,
    regions.map((region) => region.name[locale]),
    categories.map((category) => category.title[locale]),
  );

  const correctedHref = correction
    ? buildSearchUrl(locale, { ...filters, q: correction })
    : null;

  return (
    <div className="py-8">
      {/* ── Hero ── */}
      <section className="container-shell pb-2">
        <p className="text-sm uppercase tracking-[0.28em] text-[var(--color-teal)]">
          {messages.nav.explore}
        </p>
        <div className="mt-2 flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
          <h1 className="display-title text-3xl font-semibold text-[var(--color-ink)] md:text-4xl">
            {messages.explore.title}
          </h1>
          <p className="max-w-md text-sm leading-7 text-[var(--color-ink)]/60">
            {messages.explore.description}
          </p>
        </div>
      </section>

      {/* ── Filter bar ── */}
      <section className="container-shell py-4 sm:py-6">
        <form className="filter-card section-card rounded-[1.25rem] p-3 sm:rounded-[1.75rem] sm:p-4">
          <div className="grid gap-3 md:grid-cols-[1fr_auto_auto_auto]">
            {/* Search input */}
            <div className="relative">
              <Search
                size={15}
                strokeWidth={2}
                className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[var(--color-ink)]/35"
              />
              <input
                type="text"
                name="q"
                defaultValue={filters.q ?? ""}
                placeholder={messages.explore.searchPlaceholder}
                className="h-12 w-full rounded-[1rem] border border-[var(--color-ink)]/10 bg-[var(--color-mist)] pl-10 pr-4 text-sm text-[var(--color-ink)] outline-none transition focus:border-[var(--color-sky)] focus:ring-2 focus:ring-[var(--color-sky)]/10 placeholder:text-[var(--color-ink)]/35"
              />
            </div>

            {/* Region select */}
            <select
              name="region"
              defaultValue={query.region ?? ""}
              className="h-12 w-full rounded-[1rem] border border-[var(--color-ink)]/10 bg-[var(--color-mist)] px-4 text-sm text-[var(--color-ink)] outline-none transition focus:border-[var(--color-sky)] md:min-w-[160px] md:w-auto"
            >
              <option value="">{messages.explore.allRegions}</option>
              {regions.map((region) => (
                <option key={region.slug} value={region.slug}>
                  {region.name[locale]}
                </option>
              ))}
            </select>

            {/* Category select */}
            <select
              name="category"
              defaultValue={query.category ?? ""}
              className="h-12 w-full rounded-[1rem] border border-[var(--color-ink)]/10 bg-[var(--color-mist)] px-4 text-sm text-[var(--color-ink)] outline-none transition focus:border-[var(--color-sky)] md:min-w-[160px] md:w-auto"
            >
              <option value="">{messages.explore.allCategories}</option>
              {categories.map((category) => (
                <option key={category.slug} value={category.slug}>
                  {category.title[locale]}
                </option>
              ))}
            </select>

            {/* Submit */}
            <button
              type="submit"
              className="flex h-12 w-full items-center justify-center gap-2 rounded-[1rem] bg-[var(--color-sky)] px-6 text-sm font-semibold text-[var(--color-on-accent)] transition hover:opacity-90 md:w-auto"
            >
              <SlidersHorizontal size={14} strokeWidth={2.2} />
              {messages.explore.searchButton}
            </button>
          </div>
        </form>
      </section>

      {/* ── Results header ── */}
      <section className="container-shell pb-4">
        <div className="flex flex-wrap items-center gap-3">
          {/* Count */}
          <span className="rounded-full bg-[var(--color-sky)]/10 px-3.5 py-1.5 text-xs font-semibold text-[var(--color-sky-text)]">
            {places.length} {messages.explore.resultCount}
          </span>

          {/* Imlo taklifi */}
          {correction && correctedHref && (
            <Link
              href={correctedHref}
              className="flex items-center gap-1.5 rounded-full border border-[var(--color-gold)]/40 bg-[var(--color-gold)]/10 px-3.5 py-1.5 text-xs font-semibold text-[var(--color-ink)]/70 transition hover:border-[var(--color-gold)] hover:text-[var(--color-ink)]"
            >
              {messages.explore.didYouMean}
              <span className="text-[var(--color-gold-text)]">{correction}</span>
            </Link>
          )}

          {/* Active filter chips */}
          {filters.q && (
            <ActiveChip
              label={`"${filters.q}"`}
              href={buildResetUrl(locale, filters, "q")}
            />
          )}
          {activeRegion && (
            <ActiveChip
              label={activeRegion.name[locale]}
              href={buildResetUrl(locale, filters, "region")}
            />
          )}
          {activeCategory && (
            <ActiveChip
              label={activeCategory.title[locale]}
              href={buildResetUrl(locale, filters, "category")}
            />
          )}

          {/* Reset all */}
          {hasFilters && (
            <Link
              href={`/${locale}/explore`}
              className="ml-auto flex items-center gap-1.5 rounded-full border border-[var(--color-ink)]/10 px-3.5 py-1.5 text-xs font-semibold text-[var(--color-ink)]/55 transition hover:border-red-300 hover:text-red-500"
            >
              <X size={12} strokeWidth={2.5} />
              {messages.explore.resetFilters}
            </Link>
          )}
        </div>
      </section>

      {/* ── Place cards ── */}
      <section className="container-shell pb-14">
        {places.length > 0 ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" style={{ contentVisibility: "auto", containIntrinsicSize: "0 600px" } as React.CSSProperties}>
            {places.map((place) => (
              <PlaceCard
                key={place.slug}
                locale={locale}
                place={place}
                ctaLabel={messages.explore.openDetails}
              />
            ))}
          </div>
        ) : (
          <div className="space-y-8">
            <div className="section-card flex flex-col items-center gap-4 rounded-[1.75rem] px-8 py-10 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[var(--color-mist)]">
                <Search size={28} strokeWidth={1.5} className="text-[var(--color-ink)]/30" />
              </div>
              <div>
                <p className="font-semibold text-[var(--color-ink)]">{messages.explore.noResults}</p>
                <Link
                  href={`/${locale}/explore`}
                  className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[var(--color-sky)] px-5 py-2 text-sm font-semibold text-[var(--color-on-accent)] transition hover:opacity-90"
                >
                  {messages.explore.resetFilters}
                </Link>
              </div>
            </div>

            {suggestions.length > 0 && (
              <div>
                <div className="mb-4">
                  <p className="text-xs font-semibold uppercase tracking-[0.28em] text-[var(--color-sky-text)]">
                    {messages.explore.similarTitle}
                  </p>
                  <p className="mt-1.5 max-w-2xl text-sm leading-6 text-[var(--color-ink)]/55">
                    {messages.explore.similarDescription}
                  </p>
                </div>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {suggestions.map((place) => (
                    <PlaceCard
                      key={place.slug}
                      locale={locale}
                      place={place}
                      ctaLabel={messages.explore.openDetails}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

/* ── Helpers ── */

function ActiveChip({ label, href }: { label: string; href: string }) {
  return (
    <Link
      href={href}
      className="flex items-center gap-1.5 rounded-full border border-[var(--color-sky)]/30 bg-[var(--color-sky)]/8 px-3 py-1.5 text-xs font-semibold text-[var(--color-sky-text)] transition hover:bg-[var(--color-sky)]/15"
    >
      {label}
      <X size={11} strokeWidth={2.5} />
    </Link>
  );
}

function buildSearchUrl(
  locale: string,
  filters: { q?: string; region?: string; category?: string },
): string {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.region) params.set("region", filters.region);
  if (filters.category) params.set("category", filters.category);
  const qs = params.toString();
  return `/${locale}/explore${qs ? `?${qs}` : ""}`;
}

function buildResetUrl(
  locale: string,
  filters: { q?: string; region?: string; category?: string },
  remove: "q" | "region" | "category"
): string {
  const params = new URLSearchParams();
  if (filters.q && remove !== "q") params.set("q", filters.q);
  if (filters.region && remove !== "region") params.set("region", filters.region);
  if (filters.category && remove !== "category") params.set("category", filters.category);
  const qs = params.toString();
  return `/${locale}/explore${qs ? `?${qs}` : ""}`;
}
