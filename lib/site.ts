/** Canonical production host for SEO, sitemaps, and absolute metadata. */
export const SITE_URL = "https://netaworth.vercel.app";

export const SITE_NAME = "NetaWorth";

export const SITE_TITLE =
  "NetaWorth: net worth and declared assets of India’s MLAs and MPs";

export const SITE_DESCRIPTION =
  "Look up the net worth of any sitting MLA or MP in India: declared assets, liabilities, criminal cases and past affidavits, from ECI, ADR and MyNeta records.";

export const SITE_KEYWORDS = [
  "NetaWorth",
  "MLA assets",
  "MP assets India",
  "election affidavit",
  "declared wealth",
  "Lok Sabha net worth",
  "Rajya Sabha assets",
  "MyNeta",
  "ADR",
  "ECI affidavit",
  "Indian politicians wealth",
  "sitting MLA assets",
];

export function absoluteUrl(path = "/"): string {
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return new URL(normalized, SITE_URL).toString();
}
