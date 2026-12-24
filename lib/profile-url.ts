import { toMapStateName } from "./geo-names.ts";

export type House = "assembly" | "lok_sabha" | "rajya_sabha";

export const HOUSE_SEGMENT: Record<House, string> = {
  assembly: "mla",
  lok_sabha: "lok-sabha",
  rajya_sabha: "rajya-sabha",
};

export type ProfileKey = {
  chamber: House;
  state: string;
  name: string;
  constituency?: string | null;
};

export function slugify(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/['’.]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function statePath(chamber: House, state: string): string {
  return `/${HOUSE_SEGMENT[chamber]}/${slugify(toMapStateName(state))}`;
}

/** Rajya Sabha members have no seat, so their address carries only the name. */
export function profileSlug({ chamber, name, constituency }: ProfileKey): string {
  const seat = chamber === "rajya_sabha" ? "" : (constituency ?? "").replace(/\((?:SC|ST|GEN)\)/gi, " ");
  return slugify(`${name} ${seat}`);
}

export function profilePath(key: ProfileKey): string {
  return `${statePath(key.chamber, key.state)}/${profileSlug(key)}`;
}

/** For one election: which candidates now have an MLA or MP page. `latest` marks the affidavit that page is based on. */
export type MemberLinks = Record<string, { path: string; latest: boolean }>;

export const memberLinksUrl = (electionFolder: string) => `/member-links/${electionFolder.toLowerCase()}.json`;
