import type { Metadata } from "next";
import Link from "next/link";
import AverageTable, { type AverageRow } from "../components/AverageTable";
import { Breadcrumb, JsonLd, SiteFooter, SiteHeader } from "../components/SiteChrome";
import { averages, groupBy, loadEveryone, partyName } from "../../lib/all-people";
import { formatRupees } from "../../lib/format-money";
import { breadcrumbs, pageMetadata } from "../../lib/page-metadata";
import { HOUSES, HOUSE_SEGMENTS, houseSource, longDate } from "../../lib/profiles";

const PATH = "/average-net-worth-of-mla-and-mp";
const MIN_PARTY = 10;

const highestFirst = (left: AverageRow, right: AverageRow) => right.average - left.average;

async function loadAverages() {
  const everyone = await loadEveryone();
  const mlas = everyone.filter((member) => member.house === "mla");
  const [mla, lokSabha, rajyaSabha] = HOUSE_SEGMENTS.map((house): AverageRow => ({ name: HOUSES[house].plural, href: `/${house}`, ...averages(everyone.filter((member) => member.house === house)) }));
  const total = mlas.reduce((sum, member) => sum + member.assets, 0);
  return {
    houses: [mla, lokSabha, rajyaSabha],
    states: [...groupBy(mlas, (member) => member.state)].map(([name, members]): AverageRow => ({ name, href: `/mla/${members[0].stateSlug}`, ...averages(members) })).sort(highestFirst),
    parties: [...groupBy(everyone, (member) => partyName(member.party))].map(([name, members]): AverageRow => ({ name, ...averages(members) })).filter((row) => row.count >= MIN_PARTY).sort(highestFirst),
    unlisted: everyone.filter((member) => member.liabilities === null).length,
    topShare: Math.round((mlas.slice(0, 100).reduce((sum, member) => sum + member.assets, 0) / total) * 100),
  };
}

export async function generateMetadata(): Promise<Metadata> {
  const { houses: [mla, lokSabha, rajyaSabha] } = await loadAverages();
  return pageMetadata({
    title: "Average net worth of an MLA and MP in India",
    description: `The average net worth of an MLA in India is ${formatRupees(mla.average)}. For a Lok Sabha MP it is ${formatRupees(lokSabha.average)} and for a Rajya Sabha MP ${formatRupees(rajyaSabha.average)}. Compare every state and party.`,
    path: PATH,
  });
}

export default async function AverageNetWorth() {
  const { houses, states, parties, unlisted, topShare } = await loadAverages();
  const [mla, lokSabha, rajyaSabha] = houses;
  const trail = [{ name: "Home", path: "/" }];

  return (
    <><a className="skipLink" href="#main-content">Skip to the figures</a><SiteHeader current={PATH} />
      <main className="listPage" id="main-content">
        <JsonLd graph={[breadcrumbs([...trail, { name: "Average net worth", path: PATH }])]} />
        <section className="listHero">
          <Breadcrumb items={trail} current="Average net worth" />
          <h1>Average net worth of an MLA and MP</h1>
          <p>The average sitting MLA in India has a declared net worth of {formatRupees(mla.average)}. For a Lok Sabha MP it is {formatRupees(lokSabha.average)}, and for a Rajya Sabha MP {formatRupees(rajyaSabha.average)}. Most have far less: the MLA in the middle of the list has {formatRupees(mla.middle)}.</p>
        </section>
        <section className="listSection">
          <h2>By house</h2>
          <AverageTable label="House" members="members" rows={houses} />
          <p className="listNote">Net worth is declared assets minus liabilities. The middle member has as many people above them as below. It is lower than the average because a few very rich members pull the average up: the 100 richest MLAs hold {topShare}% of all the assets that MLAs declared.</p>
        </section>
        <section className="listSection">
          <h2>MLAs by state</h2>
          <AverageTable label="State" members="MLAs" rows={states} />
        </section>
        <section className="listSection">
          <h2>By party</h2>
          <AverageTable label="Party" members="MLAs and MPs" rows={parties} />
          <p className="listNote">MLAs and MPs together, for parties with {MIN_PARTY} or more of them. {unlisted} Rajya Sabha MPs are left out of the averages because their liabilities are not listed. Figures are self-declared in election affidavits, not audited. Sources: ADR reports on <a href={houseSource("mla").sourceUrl} target="_blank" rel="noreferrer">MLAs</a> ({longDate(houseSource("mla").published)}) and <a href={houseSource("rajya-sabha").sourceUrl} target="_blank" rel="noreferrer">Rajya Sabha MPs</a> ({longDate(houseSource("rajya-sabha").published)}), and <a href={houseSource("lok-sabha").sourceUrl} target="_blank" rel="noreferrer">MyNeta</a> for the 2024 Lok Sabha election. See also the <Link href="/richest-politicians-in-india">100 richest politicians in India</Link>.</p>
        </section>
      </main>
      <SiteFooter /></>
  );
}
