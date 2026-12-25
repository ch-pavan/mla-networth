import type { Metadata } from "next";
import Link from "next/link";
import PeopleTable from "../components/PeopleTable";
import { Breadcrumb, JsonLd, SiteFooter, SiteHeader } from "../components/SiteChrome";
import { groupBy, loadEveryone, partyName } from "../../lib/all-people";
import { formatRupees } from "../../lib/format-money";
import { breadcrumbs, pageMetadata } from "../../lib/page-metadata";
import { HOUSES, HOUSE_SEGMENTS, houseSource, longDate, roleLine } from "../../lib/profiles";
import { absoluteUrl } from "../../lib/site";

const TOP = 100;
const PATH = "/richest-politicians-in-india";

export async function generateMetadata(): Promise<Metadata> {
  const [first, second, third] = await loadEveryone();
  return pageMetadata({
    title: `Richest politicians in India: top ${TOP} MLAs and MPs`,
    description: `The ${TOP} richest sitting politicians in India by declared assets. ${first.name} is first with ${formatRupees(first.assets)}, then ${second.name} (${formatRupees(second.assets)}) and ${third.name} (${formatRupees(third.assets)}).`,
    path: PATH,
  });
}

export default async function RichestPoliticians() {
  const everyone = await loadEveryone();
  const people = everyone.slice(0, TOP);
  const [first, second, third] = people;
  const trail = [{ name: "Home", path: "/" }];
  const parties = [...groupBy(people, (person) => partyName(person.party))].sort((left, right) => right[1].length - left[1].length).slice(0, 3);
  const profile = (person: typeof first) => `/${person.house}/${person.stateSlug}/${person.slug}`;
  const facts = [
    ["Declared by these 100 together", formatRupees(people.reduce((sum, person) => sum + person.assets, 0))],
    ["Needed to be on this list", formatRupees(people[TOP - 1].assets)],
    ["Parties with the most people here", parties.map(([party, members]) => `${party} ${members.length}`).join(", ")],
    ["MLAs and MPs", HOUSE_SEGMENTS.map((house) => `${people.filter((person) => person.house === house).length} ${{ mla: "MLAs", "lok-sabha": "Lok Sabha", "rajya-sabha": "Rajya Sabha" }[house]}`).join(", ")],
  ];

  return (
    <><a className="skipLink" href="#main-content">Skip to the list</a><SiteHeader current={PATH} />
      <main className="listPage" id="main-content">
        <JsonLd graph={[
          breadcrumbs([...trail, { name: "Richest politicians in India", path: PATH }]),
          { "@type": "ItemList", name: `Richest politicians in India: top ${TOP}`, numberOfItems: TOP, itemListElement: people.map((person, position) => ({ "@type": "ListItem", position: position + 1, name: person.name, url: absoluteUrl(profile(person)) })) },
        ]} />
        <section className="listHero">
          <Breadcrumb items={trail} current="Richest politicians in India" />
          <h1>Richest politicians in India</h1>
          <p><Link href={profile(first)}>{first.name}</Link>, {first.party} {roleLine(first.house, first, first.state)}, is the richest, with declared assets of {formatRupees(first.assets)}. Next are <Link href={profile(second)}>{second.name}</Link> ({formatRupees(second.assets)}) and <Link href={profile(third)}>{third.name}</Link> ({formatRupees(third.assets)}). This list covers all {everyone.length.toLocaleString("en-IN")} sitting MLAs and MPs we have records for.</p>
        </section>
        <section className="listSection">
          <dl className="listFacts">{facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
          <h2>Top {TOP} by declared assets</h2>
          <PeopleTable rows={people} />
          <p className="listNote">Amounts are what each person declared in their latest election affidavit, before subtracting liabilities. They are not audited, and they can be a few years old: the year is on each person’s page. People who are not sitting MLAs or MPs are not included. Sources: ADR reports on <a href={houseSource("mla").sourceUrl} target="_blank" rel="noreferrer">MLAs</a> ({longDate(houseSource("mla").published)}) and <a href={houseSource("rajya-sabha").sourceUrl} target="_blank" rel="noreferrer">Rajya Sabha MPs</a> ({longDate(houseSource("rajya-sabha").published)}), and <a href={houseSource("lok-sabha").sourceUrl} target="_blank" rel="noreferrer">MyNeta</a> for the 2024 Lok Sabha election.</p>
        </section>
        <section className="listSection">
          <h2>More lists</h2>
          <ul className="stateLinks">
            {HOUSE_SEGMENTS.map((house) => <li key={house}><Link href={`/${house}`}>Richest {HOUSES[house].plural}</Link><span>Top 50, and every state</span></li>)}
            <li><Link href="/average-net-worth-of-mla-and-mp">Average net worth</Link><span>By house, state and party</span></li>
          </ul>
        </section>
      </main>
      <SiteFooter /></>
  );
}
