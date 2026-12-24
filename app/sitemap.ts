import type { MetadataRoute } from "next";
import { HOUSE_SEGMENTS, houseSource, loadState, statesFor } from "../lib/profiles";
import { absoluteUrl } from "../lib/site";

export const dynamic = "force-static";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const entries: MetadataRoute.Sitemap = ["/", "/map", "/about"].map((path) => ({ url: absoluteUrl(path) }));
  for (const house of HOUSE_SEGMENTS) {
    const { published } = houseSource(house);
    const lastModified = published.length > 4 ? published : undefined;
    entries.push({ url: absoluteUrl(`/${house}`), lastModified });
    for (const { slug } of statesFor(house)) {
      const file = await loadState(house, slug);
      entries.push({ url: absoluteUrl(`/${house}/${slug}`), lastModified });
      for (const person of file?.people ?? []) entries.push({ url: absoluteUrl(`/${house}/${slug}/${person.slug}`), lastModified });
    }
  }
  return entries;
}
