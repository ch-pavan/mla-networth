import type { Metadata } from "next";
import Link from "next/link";
import HomeExplorer from "./components/HomeExplorer";
import { JsonLd } from "./components/SiteChrome";
import { loadHomeSnapshot } from "../lib/home-snapshot";
import { languageLinks } from "../lib/hindi";
import { pageMetadata } from "../lib/page-metadata";
import { HOUSES, HOUSE_SEGMENTS, houseSource, statesFor } from "../lib/profiles";
import { SITE_DESCRIPTION, SITE_KEYWORDS, SITE_NAME, SITE_TITLE, SITE_URL, absoluteUrl } from "../lib/site";

export const metadata: Metadata = {
  ...pageMetadata({ title: SITE_TITLE, description: SITE_DESCRIPTION, path: "/", languages: languageLinks("/") }),
  title: { absolute: SITE_TITLE },
};

const organization = { "@id": `${SITE_URL}/#organization` };
const siteGraph = [
  {
    "@type": "WebSite",
    "@id": `${SITE_URL}/#website`,
    url: absoluteUrl("/"),
    name: SITE_NAME,
    alternateName: ["Neta Worth", "NetaWorth India", "netaworth.app"],
    description: SITE_DESCRIPTION,
    inLanguage: "en-IN",
    publisher: organization,
  },
  {
    "@type": "Organization",
    ...organization,
    name: SITE_NAME,
    url: absoluteUrl("/"),
    logo: absoluteUrl("/favicon.svg"),
    description: SITE_DESCRIPTION,
  },
  {
    "@type": "Dataset",
    "@id": `${SITE_URL}/#dataset`,
    name: "Indian election affidavit wealth declarations",
    description: SITE_DESCRIPTION,
    url: absoluteUrl("/"),
    creator: organization,
    license: "https://creativecommons.org/licenses/by/4.0/",
    isAccessibleForFree: true,
    keywords: SITE_KEYWORDS,
  },
];

export default async function Home() {
  return (
    <HomeExplorer initial={await loadHomeSnapshot(12)}>
      <JsonLd graph={siteGraph} />
      <section id="browse" className="section browse">
        <div className="sectionHead"><div><h2>Browse by state</h2><p>Every MLA and MP has a page with declared assets, liabilities, cases and past affidavits.</p></div></div>
        <ul className="stateLinks browseLists">
          <li><Link href="/richest-politicians-in-india">Richest politicians in India</Link><span>The top 100 MLAs and MPs in one list</span></li>
          <li><Link href="/average-net-worth-of-mla-and-mp">Average net worth of an MLA and MP</Link><span>By house, state and party</span></li>
        </ul>
        <div className="browseGrid">
          {HOUSE_SEGMENTS.map((house) => (
            <div key={house}>
              <h3><Link href={`/${house}`}>{HOUSES[house].plural}</Link> <span>{houseSource(house).count.toLocaleString("en-IN")}</span></h3>
              <p>{statesFor(house).map((entry) => <Link key={entry.slug} href={`/${house}/${entry.slug}`}>{entry.state}</Link>)}</p>
            </div>
          ))}
        </div>
      </section>
    </HomeExplorer>
  );
}
