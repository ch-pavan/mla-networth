import type { Metadata } from "next";
import Link from "next/link";
import HindiPage from "../components/HindiChrome";
import HindiSearch from "../components/HindiSearch";
import { HINDI_HOUSES, HINDI_STATES, hindiMoney, languageLinks } from "../../lib/hindi";
import { pageMetadata } from "../../lib/page-metadata";
import { HOUSE_SEGMENTS, statesFor } from "../../lib/profiles";

export const metadata: Metadata = pageMetadata({
  title: "विधायकों और सांसदों की घोषित संपत्ति",
  description: "उत्तर प्रदेश, बिहार, मध्य प्रदेश, राजस्थान और छह अन्य राज्यों के विधायकों और सांसदों की संपत्ति, देनदारियां और आपराधिक मामले, उनके चुनावी हलफ़नामों से।",
  path: "/hi",
  languages: languageLinks("/"),
  locale: "hi_IN",
});

export default function HindiHome() {
  return (
    <HindiPage>
      <main className="listPage" id="main-content">
        <section className="listHero">
          <h1>आपके नेता की संपत्ति कितनी है?</h1>
          <p>विधायकों और सांसदों ने अपने चुनावी हलफ़नामों में जो संपत्ति घोषित की है, उसे यहां देखें। हिंदी में अभी दस राज्य हैं। बाकी राज्य अंग्रेज़ी में हैं।</p>
          <HindiSearch />
        </section>
        {HOUSE_SEGMENTS.map((house) => {
          const states = statesFor(house).filter((entry) => entry.slug in HINDI_STATES);
          return (
            <section className="listSection" key={house}>
              <h2>{HINDI_HOUSES[house].member}</h2>
              <ul className="stateLinks">
                {states.map((entry) => (
                  <li key={entry.slug}><Link href={`/hi/${house}/${entry.slug}`}>{HINDI_STATES[entry.slug]}</Link><span>{entry.count} · औसत {hindiMoney(entry.totalAssets / entry.count)}</span></li>
                ))}
              </ul>
            </section>
          );
        })}
      </main>
    </HindiPage>
  );
}
