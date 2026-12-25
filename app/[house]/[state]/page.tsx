import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import PeopleTable from "../../components/PeopleTable";
import { Breadcrumb, JsonLd, SiteFooter, SiteHeader } from "../../components/SiteChrome";
import { formatRupees } from "../../../lib/format-money";
import { HINDI_STATES, languageLinks } from "../../../lib/hindi";
import { breadcrumbs, pageMetadata } from "../../../lib/page-metadata";
import { HOUSES, HOUSE_SEGMENTS, houseSource, isHouse, loadState, statesFor } from "../../../lib/profiles";

export const dynamicParams = false;

type Props = { params: Promise<{ house: string; state: string }> };

export function generateStaticParams() {
  return HOUSE_SEGMENTS.flatMap((house) => statesFor(house).map((entry) => ({ house, state: entry.slug })));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { house, state: slug } = await params;
  const file = isHouse(house) ? await loadState(house, slug) : null;
  if (!isHouse(house) || !file) return {};
  const { plural } = HOUSES[house];
  const richest = file.people[0];
  return pageMetadata({
    title: file.people.length > 1
      ? `Richest ${plural} in ${file.state}: all ${file.people.length} ranked by assets`
      : `${file.state} ${HOUSES[house].member}: declared assets`,
    description: `Declared assets, liabilities and criminal cases of ${file.people.length} ${plural} from ${file.state}, from their election affidavits. Highest: ${richest.name} with ${formatRupees(richest.assets)}.`,
    path: `/${house}/${slug}`,
    languages: slug in HINDI_STATES ? languageLinks(`/${house}/${slug}`) : undefined,
  });
}

export default async function StatePage({ params }: Props) {
  const { house, state: slug } = await params;
  const file = isHouse(house) ? await loadState(house, slug) : null;
  if (!isHouse(house) || !file) notFound();
  const { plural, member, members } = HOUSES[house];
  const { state, people } = file;
  const single = people.length === 1;
  const total = people.reduce((sum, person) => sum + person.assets, 0);
  const middle = people[Math.floor(people.length / 2)];
  const trail = [{ name: "Home", path: "/" }, { name: plural, path: `/${house}` }];
  const otherHouses = HOUSE_SEGMENTS.filter((other) => other !== house && statesFor(other).some((entry) => entry.slug === slug));

  return (
    <><a className="skipLink" href="#main-content">Skip to the list</a><SiteHeader section={`/${house}`} />
      <main className="listPage" id="main-content">
        <JsonLd graph={[breadcrumbs([...trail, { name: state, path: `/${house}/${slug}` }])]} />
        <section className="listHero">
          <Breadcrumb items={trail} current={state} />
          <h1>{single ? `${member} from ${state}` : `Richest ${plural} in ${state}`}</h1>
          <p>{single
            ? `${people[0].name} (${people[0].party}) declared assets of ${formatRupees(total)}.`
            : `${people.length} ${members} from ${state}, ranked by declared assets. Together they declared ${formatRupees(total)}. The average is ${formatRupees(total / people.length)}, and the person in the middle of the list declared ${formatRupees(middle.assets)}.`}</p>
        </section>
        <section className="listSection">
          <PeopleTable house={house} rows={people.map((person) => ({ ...person, state, stateSlug: slug }))} />
          <p className="listNote">Amounts are self-declared, not audited. Source: <a href={houseSource(house).sourceUrl} target="_blank" rel="noreferrer">ADR and MyNeta</a>.{otherHouses.map((other) => <span key={other}> See also <Link href={`/${other}/${slug}`}>{HOUSES[other].plural} from {state}</Link>.</span>)}</p>
        </section>
      </main>
      <SiteFooter /></>
  );
}
