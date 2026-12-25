import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import HindiPage from "../../../components/HindiChrome";
import LinkRows from "../../../components/LinkRows";
import { Breadcrumb, JsonLd } from "../../../components/SiteChrome";
import { HINDI_HOUSES, HINDI_STATES, NOT_LISTED, hindiMoney, hindiName, hindiParty, hindiSeat, languageLinks } from "../../../../lib/hindi";
import { breadcrumbs, pageMetadata } from "../../../../lib/page-metadata";
import { HOUSE_SEGMENTS, houseSource, isHouse, loadState, statesFor } from "../../../../lib/profiles";

export const dynamicParams = false;

type Props = { params: Promise<{ house: string; state: string }> };

export function generateStaticParams() {
  return HOUSE_SEGMENTS.flatMap((house) => statesFor(house).filter((entry) => entry.slug in HINDI_STATES).map((entry) => ({ house, state: entry.slug })));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { house, state: slug } = await params;
  const file = isHouse(house) ? await loadState(house, slug) : null;
  if (!isHouse(house) || !file) return {};
  const state = HINDI_STATES[slug];
  const { member } = HINDI_HOUSES[house];
  return pageMetadata({
    title: `${state} के सबसे अमीर ${member}: सभी ${file.people.length} की घोषित संपत्ति`,
    description: `${state} के ${file.people.length} ${member}, घोषित संपत्ति के क्रम में। सबसे ऊपर: ${hindiName(file.people[0].name)}, ${hindiMoney(file.people[0].assets)}। देनदारियां और आपराधिक मामले भी देखें।`,
    path: `/hi/${house}/${slug}`,
    languages: languageLinks(`/${house}/${slug}`),
    locale: "hi_IN",
  });
}

export default async function HindiStatePage({ params }: Props) {
  const { house, state: slug } = await params;
  const file = isHouse(house) ? await loadState(house, slug) : null;
  if (!isHouse(house) || !file) notFound();
  const state = HINDI_STATES[slug];
  const { member } = HINDI_HOUSES[house];
  const { people } = file;
  const total = people.reduce((sum, person) => sum + person.assets, 0);
  const trail = [{ name: "होम", path: "/hi" }];
  const current = `${state} के ${member}`;
  const hasSeat = house !== "rajya-sabha";

  return (
    <HindiPage>
      <main className="listPage" id="main-content">
        <JsonLd graph={[breadcrumbs([...trail, { name: current, path: `/hi/${house}/${slug}` }])]} />
        <section className="listHero">
          <Breadcrumb items={trail} current={current} />
          <h1>{state} के सबसे अमीर {member}</h1>
          <p>{state} के {people.length} {member}, घोषित संपत्ति के क्रम में। कुल घोषित संपत्ति {hindiMoney(total)} और औसत {hindiMoney(total / people.length)} है।</p>
        </section>
        <section className="listSection">
          <div className={hasSeat ? "listTable withPlace" : "listTable"}>
            <table>
              <thead><tr><th>क्रम</th><th>नाम</th>{hasSeat && <th>क्षेत्र</th>}<th>घोषित संपत्ति</th><th>देनदारियां</th><th>आपराधिक मामले</th></tr></thead>
              <LinkRows>
                {people.map((person, position) => (
                  <tr key={person.slug}>
                    <td className="muted">{position + 1}</td>
                    <td><Link href={`/hi/${house}/${slug}/${person.slug}`}>{hindiName(person.name)}</Link><span>{hindiParty(person.party)}{hasSeat && <i className="rowPlace"> · {hindiSeat(person.constituency ?? "")}</i>}</span></td>
                    {hasSeat && <td>{hindiSeat(person.constituency ?? "")}</td>}
                    <td className="money">{hindiMoney(person.assets)}</td>
                    <td>{hindiMoney(person.liabilities)}</td>
                    <td>{person.cases ?? NOT_LISTED}</td>
                  </tr>
                ))}
              </LinkRows>
            </table>
          </div>
          <p className="listNote">रकम खुद घोषित की गई है, इसका ऑडिट नहीं हुआ है। स्रोत: <a href={houseSource(house).sourceUrl} target="_blank" rel="noreferrer">ADR और MyNeta</a></p>
        </section>
      </main>
    </HindiPage>
  );
}
