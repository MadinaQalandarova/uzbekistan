import type { MetadataRoute } from "next";

import { getPlaces, getRegions } from "@/lib/data/catalog-service";
import { locales } from "@/lib/i18n";
import { SITE_URL } from "@/lib/seo";

/* Har soatda qayta yasaladi — admin qo'shgan yangi joylar ham kiradi */
export const revalidate = 3600;

function entry(
  path: string,
  priority: number,
  changeFrequency: MetadataRoute.Sitemap[number]["changeFrequency"],
): MetadataRoute.Sitemap {
  const languages = Object.fromEntries(locales.map((lang) => [lang, `${SITE_URL}/${lang}${path}`]));

  return locales.map((lang) => ({
    url: `${SITE_URL}/${lang}${path}`,
    changeFrequency,
    priority,
    alternates: { languages },
  }));
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [places, regions] = await Promise.all([getPlaces(), getRegions()]);

  return [
    ...entry("", 1, "weekly"),
    ...entry("/explore", 0.8, "weekly"),
    ...entry("/regions", 0.8, "monthly"),
    ...entry("/map", 0.6, "monthly"),
    ...regions.flatMap((region) => entry(`/regions/${region.slug}`, 0.7, "monthly")),
    ...places.flatMap((place) => entry(`/places/${place.slug}`, 0.9, "weekly")),
  ];
}
