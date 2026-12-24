import { seatName } from "./geo-names";
import type { House } from "./profile-url";
import { HOUSE_SEGMENTS, loadState, statesFor, type HouseSegment, type Profile } from "./profiles";
import { HOUSE_BADGE, growthStats, trailKey, type HomeSnapshot, type Representative } from "./representatives";
import { searchEntry } from "./search";

const CHAMBER: Record<HouseSegment, House> = { mla: "assembly", "lok-sabha": "lok_sabha", "rajya-sabha": "rajya_sabha" };
const CRORE = 1e7;

type Entry = { chamber: House; state: string; person: Profile };

function representative({ chamber, state, person }: Entry): Representative {
  const constituency = person.constituency ? seatName(person.constituency) : "Rajya Sabha";
  const values = person.history.map(([, assets]) => assets / CRORE);
  return {
    name: person.name,
    state,
    constituency,
    party: person.party,
    assets: person.assets / CRORE,
    liabilities: person.liabilities === null ? null : person.liabilities / CRORE,
    growth: values.length > 1 && values[0] > 0 ? Math.round((values.at(-1)! / values[0] - 1) * 100) : 0,
    years: person.history.map(([year]) => year),
    values,
    cases: person.cases,
    historical: values.length > 1,
    education: person.education ?? undefined,
    age: person.age,
    gender: person.gender ?? undefined,
    sourceRank: person.rank,
    sourceUrl: person.affidavitUrl ?? undefined,
    chamber,
    search: searchEntry({ name: person.name, party: person.party, constituency, state, house: HOUSE_BADGE[chamber] }),
  };
}

export async function loadHomeSnapshot(limit: number): Promise<HomeSnapshot> {
  const files = await Promise.all(HOUSE_SEGMENTS.flatMap((house) => statesFor(house).map(async ({ slug }) => ({ house, file: await loadState(house, slug) }))));
  const entries = files.flatMap(({ house, file }) => (file?.people ?? []).map((person): Entry => ({ chamber: CHAMBER[house], state: file!.state, person })));
  const top = [...entries].sort((left, right) => right.person.assets - left.person.assets).slice(0, limit);
  const known = entries.filter(({ person }) => person.liabilities !== null);
  const trailsOf = (chamber?: House) => entries
    .filter((entry) => !chamber || entry.chamber === chamber)
    .map(({ person }) => person.history.map(([, assets]) => assets / CRORE));

  return {
    rows: top.map(representative),
    trails: Object.fromEntries(top.map(({ chamber, person }) => [
      trailKey(chamber, person.rank),
      person.history.map(([year, assets, sourceUrl]) => ({ year, assets, sourceUrl })),
    ])),
    recordCount: entries.length,
    knownLiabilities: known.length,
    netWorth: known.reduce((sum, { person }) => sum + person.assets - person.liabilities!, 0) / CRORE,
    growth: {
      all: growthStats(trailsOf()),
      assembly: growthStats(trailsOf("assembly")),
      lok_sabha: growthStats(trailsOf("lok_sabha")),
      rajya_sabha: growthStats(trailsOf("rajya_sabha")),
    },
  };
}
