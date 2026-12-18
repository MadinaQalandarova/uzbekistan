import type { Metadata } from "next";

import { locales } from "@/lib/i18n";

export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL ?? "https://ozgezer.vercel.app"
).replace(/\/+$/, "");

/**
 * Har bir sahifa uchun canonical va hreflang havolalari.
 * `path` — tilsiz yo'l, masalan "/explore" yoki "/places/registon" ("" — bosh sahifa).
 */
export function localeAlternates(locale: string, path: string): Metadata["alternates"] {
  const languages: Record<string, string> = {};
  for (const lang of locales) languages[lang] = `${SITE_URL}/${lang}${path}`;
  languages["x-default"] = `${SITE_URL}/uz${path}`;

  return {
    canonical: `${SITE_URL}/${locale}${path}`,
    languages,
  };
}
