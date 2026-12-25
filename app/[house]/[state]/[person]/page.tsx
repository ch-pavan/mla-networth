import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Breadcrumb, JsonLd, SiteFooter, SiteHeader } from "../../../components/SiteChrome";
import { declaredNetWorth, formatRupees as money } from "../../../../lib/format-money";
import { HINDI_STATES, isNameChecked, languageLinks } from "../../../../lib/hindi";
import { breadcrumbs, pageMetadata } from "../../../../lib/page-metadata";
import {
  HOUSES, HOUSE_SEGMENTS, exactRupees, houseSource, isHouse, loadState, longDate, moneyPhrase, roleLine, seatName, statesFor,
  type HouseSegment, type Profile,
} from "../../../../lib/profiles";
import { absoluteUrl } from "../../../../lib/site";

export const dynamicParams = false;

type Params = { house: string; state: string; person: string };
type Props = { params: Promise<Params> };

export async function generateStaticParams(): Promise<Params[]> {
  const files = await Promise.all(HOUSE_SEGMENTS.flatMap((house) => statesFor(house).map(async ({ slug }) => ({ house, slug, file: await loadState(house, slug) }))));
  return files.flatMap(({ house, slug, file }) => (file?.people ?? []).map((person) => ({ house, state: slug, person: person.slug })));
}

async function findPerson({ house, state, person: slug }: Params) {
  if (!isHouse(house)) return null;
  const file = await loadState(house, state);
  const position = file?.people.findIndex((entry) => entry.slug === slug) ?? -1;
  return file && position >= 0 ? { house, state: file.state, people: file.people, person: file.people[position], position } : null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const path = await params;
  const found = await findPerson(path);
  if (!found) return {};
  const { house, person, state } = found;
  const address = `/${path.house}/${path.state}/${path.person}`;
  return pageMetadata({
    title: `${person.name} net worth: ${money(person.assets)} assets declared in ${person.year}`,
    description: `${person.name} (${person.party}), ${roleLine(house, person, state)}, ${moneyPhrase(person)} in the ${person.year} affidavit. See past declarations, cases and education.`,
    path: address,
    languages: path.state in HINDI_STATES && isNameChecked(person.name) ? languageLinks(address) : undefined,
  });
}

const initials = (name: string) => name.split(/\s+/).filter((word) => word.length > 1).slice(0, 2).map((word) => word[0]).join("");
const genderLabel = (value: string | null) => ({ M: "Male", MALE: "Male", F: "Female", FEMALE: "Female" })[value?.trim().toUpperCase() ?? ""] ?? null;
const orUnlisted = (value: string | number | null) => value ?? "Not listed";

function howElected(house: HouseSegment, person: Profile): string {
  if (house === "rajya-sabha") return `in the affidavit for the ${person.year}${person.termTo ? ` to ${person.termTo}` : ""} Rajya Sabha term`;
  if (person.byElectionDate) return `in the affidavit for the by-election of ${longDate(person.byElectionDate)}`;
  return `in the affidavit for the ${person.year} ${house === "mla" ? "assembly" : "Lok Sabha"} election`;
}

export default async function PersonPage({ params }: Props) {
  const path = await params;
  const found = await findPerson(path);
  if (!found) notFound();
  const { house, state, people, person, position } = found;
  const { plural } = HOUSES[house];
  const seat = person.constituency ? seatName(person.constituency) : null;
  const netWorth = declaredNetWorth(person.assets, person.liabilities);
  const [firstYear, firstAssets] = person.history[0];
  const growth = person.history.length > 1 && firstAssets > 0 ? ((person.assets - firstAssets) / firstAssets) * 100 : null;
  const largest = Math.max(1, ...person.history.map(([, assets]) => assets));
  const source = houseSource(house);
  const trail = [{ name: "Home", path: "/" }, { name: plural, path: `/${house}` }, { name: state, path: `/${house}/${path.state}` }];
  const url = `/${house}/${path.state}/${person.slug}`;
  const from = Math.max(0, Math.min(position - 3, people.length - 7));
  const nearby = people.slice(from, from + 7).filter((entry) => entry.slug !== person.slug);
  const facts: [string, string | number][] = [
    ["Party", person.party],
    ...(seat ? [["Constituency", seat] as [string, string]] : []),
    ["State / UT", state],
    [house === "rajya-sabha" ? "Term" : "Elected", house === "rajya-sabha" ? `${person.year} to ${person.termTo ?? "not listed"}` : person.byElectionDate ? `${longDate(person.byElectionDate)} (by-election)` : person.year],
    ["Total assets", exactRupees(person.assets)],
    ["Total liabilities", person.liabilities === null ? "Not listed" : exactRupees(person.liabilities)],
    ["Education", orUnlisted(person.education)],
    ["Age in affidavit", orUnlisted(person.age)],
    ...(genderLabel(person.gender) ? [["Gender", genderLabel(person.gender)!] as [string, string]] : []),
    ["Declared criminal cases", orUnlisted(person.cases)],
    ["Serious IPC / BNS counts", orUnlisted(person.seriousCases)],
    ["PAN declared", person.panDeclared === null ? "Not listed" : person.panDeclared ? "Yes" : "No"],
  ];

  return (
    <><a className="skipLink" href="#main-content">Skip to public record</a><SiteHeader section={`/${house}`} />
      <main className="personPage profilePage" id="main-content">
        <JsonLd graph={[
          breadcrumbs([...trail, { name: person.name, path: url }]),
          {
            "@type": "ProfilePage",
            "@id": absoluteUrl(url),
            url: absoluteUrl(url),
            // Google rejects a date without a time and time zone here.
            dateModified: source.published.length > 4 ? `${source.published}T00:00:00+05:30` : undefined,
            mainEntity: { "@type": "Person", name: person.name, jobTitle: HOUSES[house].member, affiliation: { "@type": "Organization", name: person.party }, workLocation: { "@type": "Place", name: seat ? `${seat}, ${state}` : state } },
          },
        ]} />
        <section className="personHero">
          <Breadcrumb items={trail} current={person.name} />
          <div className="personHeroGrid">
            <div className="personMonogram" aria-hidden="true">{initials(person.name)}</div>
            <div><h1>{person.name}</h1><p><b>{person.party}</b> · {roleLine(house, person, state)}</p></div>
            <div className="personNet"><small>Net worth (assets less liabilities)</small><b>{money(netWorth, "Not listed")}</b><span>{netWorth === null ? "Liabilities are not listed in the source" : "Based on declared values"}</span></div>
          </div>
        </section>
        <section className="personContent">
          <div className="personMain">
            <p className="personSummary">
              {person.name} {moneyPhrase(person)} {howElected(house, person)}.{" "}
              That ranks {person.rank.toLocaleString("en-IN")} of {source.count.toLocaleString("en-IN")} {plural} nationally{people.length > 1 ? ` and ${position + 1} of ${people.length} in ${state}` : ""}.
              {growth !== null && ` The earliest matched affidavit, from ${firstYear}, listed ${money(firstAssets)}.`}
            </p>
            {person.note && <p className="personNote">{person.note}</p>}
            <div className="personMetrics">
              <article><small>Declared assets</small><b>{money(person.assets)}</b></article>
              <article><small>Liabilities</small><b>{money(person.liabilities, "Not listed")}</b></article>
              <article><small>Declared criminal cases</small><b>{orUnlisted(person.cases)}</b></article>
              {growth !== null && <article><small>Change since {firstYear}</small><b className={growth >= 0 ? "positive" : "negative"}>{growth >= 0 ? "+" : "−"}{Math.abs(growth).toLocaleString("en-IN", { maximumFractionDigits: 0 })}%</b></article>}
            </div>
            <article className="personTimeline">
              <header><div><h2>Declared assets over time</h2></div><small>Tap a bar to open its source</small></header>
              <div className="personBars">
                {person.history.map(([year, assets, sourceUrl]) => (
                  <a href={sourceUrl} target="_blank" rel="noreferrer" className="personBar" key={`${year}-${assets}`}>
                    <b>{money(assets)}</b><div><i style={{ height: `${Math.max(12, (assets / largest) * 220)}px` }}></i></div><time>{year}</time>
                  </a>
                ))}
              </div>
              {person.history.length === 1 && <p className="singleRecord">No earlier affidavit has been matched to this person yet.</p>}
            </article>
            {nearby.length > 0 && (
              <section className="nearby">
                <h2>Other {plural} from {state}</h2>
                <ul>{nearby.map((entry) => <li key={entry.slug}><Link href={`/${house}/${path.state}/${entry.slug}`}>{entry.name}</Link><span>{entry.party}{entry.constituency ? ` · ${seatName(entry.constituency)}` : ""}</span><b>{money(entry.assets)}</b></li>)}</ul>
                <Link className="nearbyAll" href={`/${house}/${path.state}`}>See all {statesFor(house).find((entry) => entry.slug === path.state)?.count} from {state}</Link>
              </section>
            )}
          </div>
          <aside className="personFacts">
            <h2>Record details</h2>
            <dl>{facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
            {person.affidavitUrl && <a href={person.affidavitUrl} target="_blank" rel="noreferrer">{person.affidavitUrl.includes("myneta.info") ? "Open the affidavit on MyNeta" : "Open the affidavit"}</a>}
            {person.affidavitUrl !== source.sourceUrl && <a href={source.sourceUrl} target="_blank" rel="noreferrer">Open the national source</a>}
            <p>These figures are self-declared, not audited. A change in assets does not by itself show wrongdoing. <Link href="/about#corrections">Report a mistake</Link></p>
          </aside>
        </section>
      </main>
      <SiteFooter /></>
  );
}
