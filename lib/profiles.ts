import index from "../data/profiles/index.json";
import { formatRupees } from "./format-money";

export type HouseSegment = "mla" | "lok-sabha" | "rajya-sabha";

export type Profile = {
  slug: string;
  name: string;
  party: string;
  constituency: string | null;
  year: number;
  byElectionDate: string | null;
  termTo: number | null;
  age: number | null;
  gender: string | null;
  assets: number;
  liabilities: number | null;
  cases: number | null;
  seriousCases: number | null;
  education: string | null;
  panDeclared: boolean | null;
  rank: number;
  affidavitUrl: string | null;
  history: [year: number, assets: number, sourceUrl: string][];
};

export type StateFile = { state: string; people: Profile[] };

export const HOUSES: Record<HouseSegment, { plural: string; member: string; members: string }> = {
  mla: { plural: "MLAs", member: "MLA", members: "sitting MLAs" },
  "lok-sabha": { plural: "Lok Sabha MPs", member: "Lok Sabha MP", members: "winners of the 2024 Lok Sabha election" },
  "rajya-sabha": { plural: "Rajya Sabha MPs", member: "Rajya Sabha MP", members: "sitting Rajya Sabha MPs" },
};

export const HOUSE_SEGMENTS = Object.keys(HOUSES) as HouseSegment[];

export function isHouse(value: string): value is HouseSegment {
  return Object.hasOwn(HOUSES, value);
}

export function houseSource(house: HouseSegment) {
  return index.sources[house];
}

export function statesFor(house: HouseSegment) {
  return index.states.filter((entry) => entry.house === house);
}

export async function loadState(house: HouseSegment, slug: string): Promise<StateFile | null> {
  if (!statesFor(house).some((entry) => entry.slug === slug)) return null;
  const file = await import(`../data/profiles/${house}/${slug}.json`);
  return file.default as StateFile;
}

/** Affidavit sources print seats in capitals; keep reservation tags such as (SC) as they are. */
export function seatName(value: string): string {
  return value
    .toLowerCase()
    .replace(/(^|[\s(\-/.&])([a-z])/g, (_, before: string, letter: string) => before + letter.toUpperCase())
    .replace(/\((sc|st|gen)\)/gi, (tag) => tag.toUpperCase());
}

export function exactRupees(value: number): string {
  return `₹${value.toLocaleString("en-IN")}`;
}

export function longDate(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

export function roleLine(house: HouseSegment, person: Profile, state: string): string {
  if (house === "rajya-sabha") return `Rajya Sabha MP from ${state}`;
  const seat = seatName(person.constituency ?? "");
  return house === "mla" ? `MLA from ${seat}, ${state}` : `Lok Sabha MP elected from ${seat}, ${state}`;
}

export function moneyPhrase(person: Profile): string {
  const assets = `declared assets of ${formatRupees(person.assets)}`;
  if (person.liabilities === null) return assets;
  return person.liabilities === 0 ? `${assets} and no liabilities` : `${assets} and liabilities of ${formatRupees(person.liabilities)}`;
}
