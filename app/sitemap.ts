import type { MetadataRoute } from "next";
import { HOUSE_SEGMENTS, houseSource, loadState, statesFor } from "../lib/profiles";
import { HINDI_STATES, isNameChecked } from "../lib/hindi";
import { absoluteUrl } from "../lib/site";

export const dynamic = "force-static";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const entries: MetadataRoute.Sitemap = ["/", "/richest-politicians-in-india", "/average-net-worth-of-mla-and-mp", "/map", "/about", "/hi"].map((path) => ({ url: absoluteUrl(path) }));
  for (const house of HOUSE_SEGMENTS) {
    const { published } = houseSource(house);
    const lastModified = published.length > 4 ? published : undefined;
    entries.push({ url: absoluteUrl(`/${house}`), lastModified });
    for (const { slug } of statesFor(house)) {
      const file = await loadState(house, slug);
      entries.push({ url: absoluteUrl(`/${house}/${slug}`), lastModified });
      if (slug in HINDI_STATES) {
        entries.push({ url: absoluteUrl(`/hi/${house}/${slug}`), lastModified });
        for (const person of file?.people ?? []) if (isNameChecked(person.name)) entries.push({ url: absoluteUrl(`/hi/${house}/${slug}/${person.slug}`), lastModified });
      }
      for (const person of file?.people ?? []) entries.push({ url: absoluteUrl(`/${house}/${slug}/${person.slug}`), lastModified });
    }
  }
  return entries;
}
