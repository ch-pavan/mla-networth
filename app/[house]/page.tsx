import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import PeopleTable, { type PeopleRow } from "../components/PeopleTable";
import { Breadcrumb, JsonLd, SiteFooter, SiteHeader } from "../components/SiteChrome";
import { formatRupees } from "../../lib/format-money";
import { breadcrumbs, pageMetadata } from "../../lib/page-metadata";
import { HOUSES, HOUSE_SEGMENTS, houseSource, isHouse, loadState, longDate, statesFor } from "../../lib/profiles";

export const dynamicParams = false;
const TOP = 50;

type Props = { params: Promise<{ house: string }> };

export function generateStaticParams() {
  return HOUSE_SEGMENTS.map((house) => ({ house }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { house } = await params;
  if (!isHouse(house)) return {};
  const { plural } = HOUSES[house];
  const count = houseSource(house).count.toLocaleString("en-IN");
  return pageMetadata({
    title: `Richest ${plural} in India: top ${TOP} by declared assets`,
    description: `The ${TOP} richest ${plural} in India out of ${count}, ranked by assets declared in election affidavits, with a full list for every state.`,
    path: `/${house}`,
  });
}

export default async function HousePage({ params }: Props) {
  const { house } = await params;
  if (!isHouse(house)) notFound();
  const { plural, members } = HOUSES[house];
  const states = statesFor(house);
  const source = houseSource(house);
  const files = await Promise.all(states.map(async (entry) => ({ entry, file: await loadState(house, entry.slug) })));
  const rows = files
    .flatMap(({ entry, file }): (PeopleRow & { rank: number })[] => (file?.people ?? []).map((person) => ({ ...person, state: entry.state, stateSlug: entry.slug })))
    .sort((left, right) => left.rank - right.rank)
    .slice(0, TOP);
  const trail = [{ name: "Home", path: "/" }];

  return (
    <><a className="skipLink" href="#main-content">Skip to the list</a><SiteHeader current={`/${house}`} />
      <main className="listPage" id="main-content">
        <JsonLd graph={[breadcrumbs([...trail, { name: plural, path: `/${house}` }])]} />
        <section className="listHero">
          <Breadcrumb items={trail} current={plural} />
          <h1>Richest {plural} in India</h1>
          <p>{source.count.toLocaleString("en-IN")} {members}, ranked by the assets they declared in their election affidavits. Source: <a href={source.sourceUrl} target="_blank" rel="noreferrer">ADR and MyNeta</a>{source.published.length > 4 ? `, published ${longDate(source.published)}` : ""}.</p>
        </section>
        <section className="listSection">
          <h2>Choose a state</h2>
          <ul className="stateLinks">
            {[...states].sort((left, right) => left.state.localeCompare(right.state)).map((entry) => (
              <li key={entry.slug}><Link href={`/${house}/${entry.slug}`}>{entry.state}</Link><span>{entry.count} · average {formatRupees(entry.totalAssets / entry.count)}</span></li>
            ))}
          </ul>
        </section>
        <section className="listSection"><h2>Top {TOP}</h2><PeopleTable house={house} rows={rows} showState /><p className="listNote">See also the <Link href="/richest-politicians-in-india">100 richest politicians in India</Link> and the <Link href="/average-net-worth-of-mla-and-mp">average net worth of an MLA and MP</Link>.</p></section>
      </main>
      <SiteFooter /></>
  );
}
