/** Everyday names for parties the sources print in one fixed form. */
const PARTY_NAMES: [pattern: RegExp, names: string][] = [
  [/^BJP$/, "Bharatiya Janata Party"],
  [/^INC$/, "Indian National Congress"],
  [/^M?AITC$/, "TMC All India Trinamool Congress"],
  [/^Nationalist Citizens/, "NCPI"],
  [/^TDP$/, "Telugu Desam Party"],
  [/^SP$/, "Samajwadi Party"],
  [/^AAP$/, "Aam Aadmi Party"],
  [/^BRS$/, "Bharat Rashtra Samithi TRS"],
  [/^YSRCP$/, "YSR Congress Party"],
  [/^DMK$/, "Dravida Munnetra Kazhagam"],
  [/^AIADMK$/, "ADMK Anna Dravida Munnetra Kazhagam"],
  [/^RJD$/, "Rashtriya Janata Dal"],
  [/^BJD$/, "Biju Janata Dal"],
  [/^BSP$/, "Bahujan Samaj Party"],
  [/^SAD$/, "Shiromani Akali Dal"],
  [/^JMM$/, "Jharkhand Mukti Morcha"],
  [/^IND$/, "Independent"],
  [/^JD\(U\)$/, "Janata Dal United"],
  [/^JD\(S\)$|^Janata Dal \(Secular\)$/, "JDS Janata Dal Secular"],
  [/^CPI/, "Communist Party of India"],
  [/^CPI\(M\)$/, "Marxist"],
  [/^NCP|^Nationalist Congress/, "NCP Nationalist Congress Party"],
  [/Sharadchandra/, "Sharad Pawar"],
  [/Uddhav/, "Shiv Sena UBT"],
  [/^JKNC$|National Conference/, "JKNC Jammu Kashmir National Conference"],
  [/^Janasena/, "Jana Sena JSP"],
  [/^Lok Janshakti/, "LJP"],
  [/Ittehadul Muslimeen/, "AIMIM MIM"],
];

/** Plain lower-case words in their original order. */
export function searchText(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/[.'']/g, " ")
    .replace(/[^a-zA-Z0-9]+/g, " ")
    .trim()
    .toLowerCase()
    .replace(/\bchandra babu\b/g, "chandrababu");
}

/** "y s jagan" and "ys jagan" are the same name typed two ways. */
const joinInitials = (text: string) => text.replace(/\b[a-z](?: [a-z])+\b/g, (run) => run.replaceAll(" ", ""));

function searchable(value: string): string {
  const text = searchText(value);
  const joined = joinInitials(text);
  return joined === text ? text : `${text} ${joined}`;
}

/** One or two letters must start a word; otherwise "sp" would match half the list. */
const hasToken = (text: string, token: string) => (token.length < 3 ? ` ${text}`.includes(` ${token}`) : text.includes(token));

function hasQuery(text: string, query: string): boolean {
  const typed = searchText(query);
  const hasAll = (words: string) => words.split(" ").every((token) => hasToken(text, token));
  return hasAll(typed) || hasAll(joinInitials(typed));
}

export function matchesSearch(value: string, query: string): boolean {
  return !searchText(query) || hasQuery(searchable(value), query);
}

/** A party's printed name plus its short form, initials and everyday name. */
export function partySearchText(party: string): string {
  const words = searchText(party).split(" ");
  const initials = words.length > 2 ? words.map((word) => word[0]).join("") : "";
  const names = PARTY_NAMES.filter(([pattern]) => pattern.test(party)).map(([, value]) => value);
  return [party, party.replace(/[^a-zA-Z0-9]+/g, ""), initials, ...names].join(" ");
}

export type SearchEntry = { exact: string; name: string; all: string };

export function searchEntry(person: { name: string; party: string; constituency: string; state: string; house: string }): SearchEntry {
  const name = searchable(person.name);
  return {
    exact: joinInitials(searchText(person.name)),
    name,
    all: `${name} ${searchable(`${person.constituency} ${person.state} ${person.house}`)} ${searchText(partySearchText(person.party))}`,
  };
}

/** 4 exact name, 3 whole words of the name, 2 starts of its words, 1 inside the name, 0 seat, party or state only. */
export function nameScore(entry: SearchEntry, query: string): number {
  const typed = searchText(query);
  const forms = [typed, joinInitials(typed)];
  if (entry.exact === forms[1]) return 4;
  const text = ` ${entry.name} `;
  const every = (test: (token: string) => boolean) => forms.some((form) => form.split(" ").every(test));
  if (every((token) => text.includes(` ${token} `))) return 3;
  if (every((token) => text.includes(` ${token}`))) return 2;
  return hasQuery(entry.name, query) ? 1 : 0;
}

type Searchable = { search: SearchEntry; assets: number };

/** Best name matches first, then the largest declared assets. */
export function searchPeople<T extends Searchable>(people: readonly T[], query: string): T[] {
  if (!searchText(query)) return [];
  return people
    .filter((person) => hasQuery(person.search.all, query))
    .map((person) => ({ person, score: nameScore(person.search, query) }))
    .sort((left, right) => right.score - left.score || right.person.assets - left.person.assets)
    .map(({ person }) => person);
}

/** The one person a query clearly names, or null when it could mean several people. */
export function namedPerson<T extends Searchable>(people: readonly T[], query: string): T | null {
  const matches = searchPeople(people, query);
  if (matches.length === 1) return matches[0];
  for (const score of [4, 3]) {
    const named = matches.filter((person) => nameScore(person.search, query) >= score);
    if (named.length) return named.length === 1 ? named[0] : null;
  }
  return null;
}
