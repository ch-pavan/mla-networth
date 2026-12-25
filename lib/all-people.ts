import { HOUSE_SEGMENTS, loadState, statesFor, type HouseSegment, type Profile } from "./profiles";

export type Member = Profile & { house: HouseSegment; state: string; stateSlug: string };

/** Every sitting MLA and MP, highest declared assets first. */
export async function loadEveryone(): Promise<Member[]> {
  const files = await Promise.all(HOUSE_SEGMENTS.flatMap((house) => statesFor(house).map(async ({ slug, state }) => (
    ((await loadState(house, slug))?.people ?? []).map((person): Member => ({ ...person, house, state, stateSlug: slug }))
  ))));
  return files.flat().sort((left, right) => right.assets - left.assets);
}

/** The reports spell some parties in more than one way. */
const PARTY_SPELLINGS: [RegExp, string][] = [
  [/^IND$/, "Independents"],
  [/^Lok Janshakti Party ?\(Ram Vilas\)$/, "Lok Janshakti Party (Ram Vilas)"],
  [/Sharadchandra Pawar/, "NCP (Sharadchandra Pawar)"],
  [/^Shiv ?Sena \(Uddhav/, "Shiv Sena (Uddhav Balasaheb Thackeray)"],
  [/^JKNC$/, "Jammu & Kashmir National Conference"],
  [/^IUML$/, "Indian Union Muslim League"],
  [/^National Peoples Party$/, "NPP"],
  [/^Rashtriya Lok Dal$/, "RLD"],
  [/^Janata Dal \(Secular\)$/, "JD(S)"],
  [/^AGP$/, "Asom Gana Parishad"],
  [/^Zoram Peoples Movement$/, "Zoram People’s Movement"],
  [/^All India Majlis-E- ?Ittehadul Muslimeen$/, "AIMIM"],
];

export function partyName(party: string): string {
  return PARTY_SPELLINGS.find(([spelling]) => spelling.test(party))?.[1] ?? party;
}

export type Averages = { count: number; average: number; middle: number; assets: number; liabilities: number };

/** Net worth is assets minus liabilities, so members whose liabilities are not listed are left out. */
export function averages(members: Member[]): Averages {
  const known = members.filter((member): member is Member & { liabilities: number } => member.liabilities !== null);
  const worth = known.map((member) => member.assets - member.liabilities).sort((left, right) => left - right);
  const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
  const half = worth.length / 2;
  return {
    count: known.length,
    average: mean(worth),
    middle: (worth[Math.ceil(half) - 1] + worth[Math.floor(half)]) / 2,
    assets: mean(known.map((member) => member.assets)),
    liabilities: mean(known.map((member) => member.liabilities)),
  };
}

export function groupBy(members: Member[], key: (member: Member) => string): Map<string, Member[]> {
  const groups = new Map<string, Member[]>();
  for (const member of members) groups.set(key(member), [...(groups.get(key(member)) ?? []), member]);
  return groups;
}
