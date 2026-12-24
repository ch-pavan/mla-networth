import type { Metadata } from "next";
import { SITE_NAME, absoluteUrl } from "./site";

const socialImage = { url: absoluteUrl("/og.png"), width: 1731, height: 909, alt: "NetaWorth: declared assets of India’s elected representatives" };

/** Every indexable page names its own address, so Google never treats it as a copy of the home page. */
export function pageMetadata({ title, description, path }: { title: string; description: string; path: string }): Metadata {
  const url = absoluteUrl(path);
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { type: "website", locale: "en_IN", siteName: SITE_NAME, url, title, description, images: [socialImage] },
    twitter: { card: "summary_large_image", title, description, images: [socialImage.url] },
  };
}

export function breadcrumbs(items: { name: string; path: string }[]) {
  return {
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, position) => ({
      "@type": "ListItem",
      position: position + 1,
      name: item.name,
      item: absoluteUrl(item.path),
    })),
  };
}
