import type { ArchiveHistoryPoint } from "./profile-history";
import type { House } from "./profile-url";
import type { SearchEntry } from "./search";

export const HOUSE_BADGE: Record<House, string> = { assembly: "MLA", lok_sabha: "LS", rajya_sabha: "RS" };

/** A sitting MLA or MP as the home page shows them. Money is in crore. */
export type Representative = {
  name: string;
  state: string;
  constituency: string;
  party: string;
  assets: number;
  liabilities: number | null;
  growth: number;
  years: number[];
  values: number[];
  cases: number | null;
  historical: boolean;
  education?: string;
  age?: number | null;
  gender?: string;
  sourceRank: number;
  sourceUrl?: string;
  chamber: House;
  search: SearchEntry;
};

export type GrowthStats = { count: number; medianGrowthPct: number; medianIncrease: number };

/** What the home page shows before its data files arrive. */
export type HomeSnapshot = {
  rows: Representative[];
  trails: Record<string, ArchiveHistoryPoint[]>;
  recordCount: number;
  knownLiabilities: number;
  netWorth: number;
  growth: Record<House | "all", GrowthStats>;
};

export const trailKey = (chamber: House, rank: number) => `${chamber}:${rank}`;

const middle = (values: number[]) => values.sort((left, right) => left - right)[Math.floor(values.length / 2)] ?? 0;

/** Change from each person's first affidavit on record to their latest, for people who have both. */
export function growthStats(trails: readonly number[][]): GrowthStats {
  const compared = trails.filter((values) => values.length > 1 && values[0] > 0);
  return {
    count: compared.length,
    medianGrowthPct: Math.round(middle(compared.map((values) => (values.at(-1)! / values[0] - 1) * 100))),
    medianIncrease: middle(compared.map((values) => values.at(-1)! - values[0])),
  };
}
