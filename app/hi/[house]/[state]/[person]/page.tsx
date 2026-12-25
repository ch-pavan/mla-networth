import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import HindiPage from "../../../../components/HindiChrome";
import { Breadcrumb, JsonLd } from "../../../../components/SiteChrome";
import { declaredNetWorth } from "../../../../../lib/format-money";
import { HINDI_HOUSES, HINDI_STATES, NOT_LISTED, hindiEducation, hindiMoney, hindiName, hindiParty, hindiSeat, isNameChecked, languageLinks } from "../../../../../lib/hindi";
import { breadcrumbs, pageMetadata } from "../../../../../lib/page-metadata";
import { HOUSE_SEGMENTS, exactRupees, houseSource, isHouse, loadState } from "../../../../../lib/profiles";
import { absoluteUrl } from "../../../../../lib/site";

export const dynamicParams = false;

type Params = { house: string; state: string; person: string };
type Props = { params: Promise<Params> };

export async function generateStaticParams(): Promise<Params[]> {
  const files = await Promise.all(HOUSE_SEGMENTS.flatMap((house) => Object.keys(HINDI_STATES).map(async (state) => ({ house, state, file: await loadState(house, state) }))));
  return files.flatMap(({ house, state, file }) => (file?.people ?? []).map((person) => ({ house, state, person: person.slug })));
}

async function findPerson({ house, state, person: slug }: Params) {
  if (!isHouse(house)) return null;
  const people = (await loadState(house, state))?.people ?? [];
  const position = people.findIndex((entry) => entry.slug === slug);
  return position >= 0 ? { house, people, position, person: people[position] } : null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const path = await params;
  const found = await findPerson(path);
  if (!found) return {};
  const { house, person } = found;
  const name = hindiName(person.name);
  const state = HINDI_STATES[path.state];
  const place = person.constituency ? `${hindiSeat(person.constituency)}, ${state}` : state;
  const english = `/${path.house}/${path.state}/${path.person}`;
  const checked = isNameChecked(person.name);
  return {
    ...pageMetadata({
      title: `${name} की संपत्ति: ${hindiMoney(person.assets)} (${person.year})`,
      description: `${name} (${person.name}), ${hindiParty(person.party)}, ${HINDI_HOUSES[house].member}, ${place}। ${person.year} के हलफ़नामे में घोषित संपत्ति ${hindiMoney(person.assets)}, देनदारियां ${hindiMoney(person.liabilities)}।`,
      path: `/hi${english}`,
      languages: checked ? languageLinks(english) : undefined,
      locale: "hi_IN",
    }),
    ...(checked ? {} : { robots: { index: false, follow: true } }),
  };
}

export default async function HindiPersonPage({ params }: Props) {
  const path = await params;
  const found = await findPerson(path);
  if (!found) notFound();
  const { house, people, person, position } = found;
  const { member, members } = HINDI_HOUSES[house];
  const state = HINDI_STATES[path.state];
  const name = hindiName(person.name);
  const seat = person.constituency ? hindiSeat(person.constituency) : null;
  const netWorth = declaredNetWorth(person.assets, person.liabilities);
  const largest = Math.max(1, ...person.history.map(([, assets]) => assets));
  const source = houseSource(house);
  const list = `/hi/${house}/${path.state}`;
  const url = `${list}/${person.slug}`;
  const trail = [{ name: "होम", path: "/hi" }, { name: `${state} के ${member}`, path: list }];
  const from = Math.max(0, Math.min(position - 3, people.length - 7));
  const nearby = people.slice(from, from + 7).filter((entry) => entry.slug !== person.slug);
  const facts: [string, string | number][] = [
    ["पार्टी", hindiParty(person.party)],
    ...(seat ? [["क्षेत्र", seat] as [string, string]] : []),
    ["राज्य", state],
    [house === "rajya-sabha" ? "कार्यकाल" : "चुनाव वर्ष", house === "rajya-sabha" ? `${person.year} से ${person.termTo ?? NOT_LISTED}` : person.byElectionDate ? `${person.byElectionDate.slice(0, 4)} (उपचुनाव)` : person.year],
    ["कुल संपत्ति", exactRupees(person.assets)],
    ["कुल देनदारियां", person.liabilities === null ? NOT_LISTED : exactRupees(person.liabilities)],
    ["शिक्षा", hindiEducation(person.education)],
    ["हलफ़नामे में उम्र", person.age ?? NOT_LISTED],
    ["घोषित आपराधिक मामले", person.cases ?? NOT_LISTED],
  ];

  return (
    <HindiPage>
      <main className="personPage profilePage" id="main-content">
        <JsonLd graph={[
          breadcrumbs([...trail, { name, path: url }]),
          {
            "@type": "ProfilePage",
            "@id": absoluteUrl(url),
            url: absoluteUrl(url),
            inLanguage: "hi",
            mainEntity: { "@type": "Person", name, alternateName: person.name, jobTitle: member, affiliation: { "@type": "Organization", name: hindiParty(person.party) }, workLocation: { "@type": "Place", name: seat ? `${seat}, ${state}` : state } },
          },
        ]} />
        <section className="personHero">
          <Breadcrumb items={trail} current={name} />
          <div className="personHeroGrid">
            <div className="personMonogram" aria-hidden="true">{[...new Intl.Segmenter("hi").segment(name)][0].segment}</div>
            <div><h1>{name}</h1><p><span lang="en">{person.name}</span> · <b>{hindiParty(person.party)}</b> · {member}, {seat ? `${seat}, ${state}` : state}</p></div>
            <div className="personNet"><small>शुद्ध संपत्ति (देनदारियां घटाकर)</small><b>{hindiMoney(netWorth)}</b><span>{netWorth === null ? "स्रोत में देनदारियां दर्ज नहीं हैं" : "घोषित रकम के आधार पर"}</span></div>
          </div>
        </section>
        <section className="personContent">
          <div className="personMain">
            <p className="personSummary">
              {name} ने {person.year} के हलफ़नामे में {hindiMoney(person.assets)} की संपत्ति घोषित की।{" "}
              देश के {source.count.toLocaleString("en-IN")} {members} की सूची में स्थान {person.rank.toLocaleString("en-IN")}{people.length > 1 ? ` और ${state} के ${people.length} में स्थान ${position + 1}` : ""} है।
            </p>
            {person.note && <p className="personNote" lang="en">{person.note}</p>}
            <div className="personMetrics">
              <article><small>घोषित संपत्ति</small><b>{hindiMoney(person.assets)}</b></article>
              <article><small>देनदारियां</small><b>{hindiMoney(person.liabilities)}</b></article>
              <article><small>घोषित आपराधिक मामले</small><b>{person.cases ?? NOT_LISTED}</b></article>
            </div>
            <article className="personTimeline">
              <header><div><h2>समय के साथ घोषित संपत्ति</h2></div><small>स्रोत देखने के लिए बार पर टैप करें</small></header>
              <div className="personBars">
                {person.history.map(([year, assets, sourceUrl]) => (
                  <a href={sourceUrl} target="_blank" rel="noreferrer" className="personBar" key={`${year}-${assets}`}>
                    <b>{hindiMoney(assets)}</b><div><i style={{ height: `${Math.max(12, (assets / largest) * 220)}px` }}></i></div><time>{year}</time>
                  </a>
                ))}
              </div>
              {person.history.length === 1 && <p className="singleRecord">इनका कोई पुराना हलफ़नामा अभी नहीं जुड़ा है।</p>}
            </article>
            {nearby.length > 0 && (
              <section className="nearby">
                <h2>{state} के अन्य {member}</h2>
                <ul>{nearby.map((entry) => <li key={entry.slug}><Link href={`${list}/${entry.slug}`}>{hindiName(entry.name)}</Link><span>{hindiParty(entry.party)}{entry.constituency ? ` · ${hindiSeat(entry.constituency)}` : ""}</span><b>{hindiMoney(entry.assets)}</b></li>)}</ul>
                <Link className="nearbyAll" href={list}>{state} के सभी {people.length} देखें</Link>
              </section>
            )}
          </div>
          <aside className="personFacts">
            <h2>पूरा ब्योरा</h2>
            <dl>{facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
            {person.affidavitUrl && <a href={person.affidavitUrl} target="_blank" rel="noreferrer">हलफ़नामा देखें</a>}
            {person.affidavitUrl !== source.sourceUrl && <a href={source.sourceUrl} target="_blank" rel="noreferrer">मूल रिपोर्ट देखें</a>}
            <p>ये आंकड़े खुद घोषित किए गए हैं, इनका ऑडिट नहीं हुआ है। संपत्ति में बदलाव का मतलब अपने आप में गड़बड़ी नहीं है।</p>
          </aside>
        </section>
      </main>
    </HindiPage>
  );
}
