/**
 * Decides which older affidavits belong to a sitting member.
 *
 * MyNeta links one person's affidavits itself and lists them on a comparison page. Where it has not done that yet,
 * two affidavits count as one person only when the name, the age and the father's or spouse's name agree.
 */
import { parseCandidateProfileIdentity } from "./archive-generation.mjs";
import { archiveNameTokens, normalizeConstituencyLabel } from "./archive-person-history.mjs";
import { decodeMynetaCell, parseMynetaConstituencyLabel, parseRajyaSabhaTermLabel } from "./myneta-records.mjs";

const MYNETA = "https://www.myneta.info/";
const text = (html) => decodeMynetaCell(String(html ?? "").replace(/<script[\s\S]*?<\/script>|<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();

/** Age, parent or spouse, and MyNeta's own person link from one affidavit page. */
export function parsePersonPage(html) {
  const plain = text(html);
  return {
    age: parseCandidateProfileIdentity(html).age,
    relative: plain.match(/S\/o\|D\/o\|W\/o:\s*(.{0,80}?)\s*Age:/)?.[1] || null,
    group: String(html).match(/compare_profile\.php\?group_id=([\w-]+)/)?.[1] ?? null,
  };
}

function electionYear(label, seat) {
  const byElection = parseMynetaConstituencyLabel(seat, 0);
  if (byElection.electionDate) return byElection.electionYear;
  const date = seat.match(/\bBYE\b.*?\b((?:19|20)\d{2})\b/i);
  if (date) return Number(date[1]);
  const years = [...new Set((label.match(/\b(?:19|20)\d{2}\b/g) ?? []))];
  if (years.length) return Number(years.at(-1));
  if (/rajya sabha/i.test(label)) return parseRajyaSabhaTermLabel(seat).termFrom;
  // A council term: "(05-JAN-2022, 04-JAN-2028) MAHABUBNAGAR".
  const term = seat.match(/\((?:\d{1,2}-[A-Z]+-)?((?:19|20)\d{2})\s*[,-]/i);
  if (/council/i.test(label) && term) return Number(term[1]);
  const inSeat = [...new Set(seat.match(/\b(?:19|20)\d{2}\b/g) ?? [])];
  return inSeat.length === 1 ? Number(inSeat[0]) : null;
}

/** Every affidavit MyNeta has linked to one person. Ministers' yearly declarations are not election affidavits. */
export function parsePersonComparison(html) {
  const rows = [];
  for (const [row] of String(html ?? "").matchAll(/<tr[^>]*>(?:(?!<\/tr>)[\s\S])*?candidate_id=\d+(?:(?!<\/tr>)[\s\S])*<\/tr>/g)) {
    const href = row.match(/href=['"]?\/?([^'" >]*candidate\.php\?candidate_id=\d+)/)?.[1];
    const cells = [...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((cell) => text(cell[1]));
    if (!href || cells.length < 8) continue;
    const split = cells[0].lastIndexOf(" in ");
    const label = cells[0].slice(split + 4);
    if (/minister/i.test(label)) continue;
    const money = cells[7].match(/^(?:Rs\.?\s*)?([\d,]+)/);
    rows.push({
      url: new URL(href, MYNETA).href,
      name: cells[0].slice(0, split),
      label,
      seat: cells[1].replace(/\s*[:(]\s*(?:BEFORE\s+)?BYE\b.*$/i, ""),
      byElection: /\bBYE\b/i.test(cells[1]) && !/\bBEFORE\b/i.test(cells[1]),
      age: Number(cells[2]) || null,
      party: cells[3],
      year: electionYear(label, cells[1]),
      assets: money ? Number(money[1].replace(/,/g, "")) : /^nil/i.test(cells[7]) ? 0 : null,
    });
  }
  return rows;
}

const TITLES = new Set("dr shri sri smt tmt thiru thirumathi kumari km kum mr mrs ms shrimati er adv advocate capt captain col prof justice late lt lat sh shree sree alias urf and the".split(" "));
const MOHAMMAD = /^(?:md|mohd|mohamm?[ae]d|muhamm?[ae]d)$/;

/** Spelling-proof key: "Ethirajulu" and "Ethrajulu", "Velu" and "Welu" give the same key. */
export function soundKey(word) {
  const base = word.toLowerCase().replace(/ph/g, "f").replace(/[wv]/g, "v").replace(/z/g, "j").replace(/[qc]/g, "k").replace(/x/g, "ks").replace(/h/g, "").replace(/y/g, "i");
  if (!base) return word;
  return (base[0] + base.slice(1).replace(/[aeiou]/g, "")).replace(/(.)\1+/g, "$1").replace(/^[ei]/, "i").replace(/^[ou]/, "u");
}

const editDistance = (left, right) => (Math.abs(left.length - right.length) > 2 ? 9 : letterDistance(left, right));

function letterDistance(left, right) {
  const row = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (let i = 1; i <= left.length; i += 1) {
    let diagonal = row[0];
    row[0] = i;
    for (let j = 1; j <= right.length; j += 1) {
      const above = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, diagonal + (left[i - 1] === right[j - 1] ? 0 : 1));
      diagonal = above;
    }
  }
  return row[right.length];
}

function sameWord(left, right) {
  if (left === right) return true;
  const shorter = Math.min(left.length, right.length);
  if (shorter >= 3 && soundKey(left) === soundKey(right)) return true;
  return shorter >= 5 && editDistance(left, right) <= (shorter >= 8 ? 2 : 1);
}

export function nameWords(name) {
  // "S/o Gurmeet Singh" is a name; in "Manoj Kumar S/O Swai Singh" only the part before it is.
  const own = String(name ?? "").replace(/^\s*[sdwc]\s*\/\s*o\b[\s.:-]*/i, "").replace(/\b[sdwc]\s*\/\s*o\b.*$/i, "");
  const words = archiveNameTokens(own).map((word) => (MOHAMMAD.test(word) ? "mohammad" : word));
  const plain = words.filter((word) => !TITLES.has(word));
  return plain.length ? plain : words;
}

function compareNames(left, right) {
  const [a, b] = [nameWords(left), nameWords(right)];
  const [joinedA, joinedB] = [a.join(""), b.join("")];
  // One letter may differ, but not in an initial: "Selvaraj V" and "Selvaraj M" are two people.
  const typo = [...a, ...b].every((word) => word.length > 2) && Math.min(joinedA.length, joinedB.length) >= 7 && editDistance(joinedA, joinedB) <= 1;
  if (joinedA === joinedB || typo) return { overlap: 1, clash: false };
  const full = (words) => words.filter((word) => word.length > 2);
  const [short, long] = full(a).length <= full(b).length ? [a, b] : [b, a];
  const words = full(short);
  if (!words.length) return { overlap: 0, clash: true };
  const used = new Set();
  const free = (...positions) => positions.every((position) => !used.has(position));
  let hits = 0;
  for (let at = 0; at < words.length; at += 1) {
    const word = words[at];
    let found = long.findIndex((other, position) => free(position) && sameWord(word, other));
    if (found >= 0) {
      used.add(found);
      hits += 1;
      continue;
    }
    // "Gangacharan" and "Ganga Charan"
    found = long.findIndex((other, position) => position + 1 < long.length && free(position, position + 1) && sameWord(word, other + long[position + 1]));
    if (found >= 0) {
      used.add(found).add(found + 1);
      hits += 1;
      continue;
    }
    found = at + 1 < words.length ? long.findIndex((other, position) => free(position) && sameWord(word + words[at + 1], other)) : -1;
    if (found >= 0) {
      used.add(found);
      hits += 2;
      at += 1;
    }
  }
  // What is left over must not contradict: "S. M. Nasar" fits "Nasar S M", but "R. S. Bali" is not "G. S. Bali".
  const initials = short.filter((word) => word.length <= 2);
  const rest = long.filter((_, position) => !used.has(position));
  const [fewer, more] = initials.length <= rest.length ? [initials, [...rest]] : [rest, [...initials]];
  const clash = fewer.some((word) => {
    const index = more.findIndex((other) => (word.length <= 2 || other.length <= 2) && (other.startsWith(word) || word.startsWith(other)));
    if (index >= 0) more.splice(index, 1);
    return index < 0;
  });
  return { overlap: hits / words.length, clash };
}

/** Share of the shorter name's full words (initials left out) that also appear in the other name: 0 to 1. */
export const nameOverlap = (left, right) => compareNames(left, right).overlap;

/** Every full word of the shorter name is in the other one, and their initials do not contradict. */
export function sameName(left, right) {
  const { overlap, clash } = compareNames(left, right);
  return overlap === 1 && !clash;
}

const fullWords = (name) => nameWords(name).filter((word) => word.length > 2);
const soundsIdentical = (left, right) => {
  const [a, b] = [left, right].map((name) => fullWords(name).map(soundKey).sort().join(" "));
  return Boolean(a) && a === b;
};

/** Whether two spellings of a father's or spouse's name are the same person: null when either is missing. */
export function sameFamilyName(left, right) {
  if (!left || !right) return null;
  if (sameName(left, right)) return true;
  const [short, long] = [left, right].map((name) => nameWords(name).filter((word) => word.length > 2).join("")).sort((a, b) => a.length - b.length);
  if (short.length < 6) return false;
  // "Krishnasamy" and "Krishnasamikoundal": compare over the shorter length as well as in full.
  return [long, long.slice(0, short.length)].some((part) => letterDistance(short, part) <= Math.floor(part.length * 0.2));
}

/** Years by which the two stated ages disagree with the time between the affidavits. */
export function ageGap(left, right) {
  return left.age && right.age ? Math.abs((left.age - right.age) - (left.year - right.year)) : null;
}

export const memberKey = ({ state, constituency, name }) => [state, constituency, name].filter(Boolean).join("|");

/** "Jammu & Kashmir National Conference" and "JKNC" give the same key. */
export function partyKey(party) {
  const words = String(party ?? "").match(/[A-Za-z]+/g)?.filter((word) => !/^(?:of|the|and)$/i.test(word)) ?? [];
  const fullName = words.length > 1 && words.some((word) => word.length > 1 && /[a-z]/.test(word));
  return (fullName ? words.map((word) => word[0]) : words).join("").toLowerCase();
}

/** Seats match across spellings: "THALLY" and "THALLI", "MANKHURD SHIVAJINAGAR" and "Mankhurd Shivaji Nagar". */
export function sameSeatName(left, right) {
  const [a, b] = [left, right].map((seat) => normalizeConstituencyLabel(seat).replaceAll(" ", ""));
  return Boolean(a && b) && sameWord(a, b);
}

/** True when the older affidavit is the member's own father's or husband's: "Harsimrat Kaur Badal", wife of "Sukhbir Singh Badal". */
function isRelativesAffidavit(member, older) {
  if (!member.relative || !sameName(member.relative, older.name) || sameFamilyName(member.relative, older.relative)) return false;
  const relative = fullWords(member.relative);
  const own = fullWords(member.name).filter((word) => !relative.some((other) => sameWord(word, other)));
  // "Rushikesh" and "Rushikeshbhai", "Geethagopi" and "Geetha Gopi" are the member's own name.
  const theirs = fullWords(older.name);
  return own.length > 0 && !own.some((word) => theirs.some((other) => sameWord(word, other) || (Math.min(word.length, other.length) >= 4 && (word.startsWith(other) || other.startsWith(word)))));
}

/**
 * Whether an older affidavit that MyNeta has not linked belongs to a sitting member.
 * `older.won` means the older affidavit is the one that won that seat.
 */
export function samePerson(member, older) {
  const gap = ageGap(member, older);
  const name = sameName(member.name, older.name);
  const family = sameFamilyName(member.relative, older.relative);
  const sameSeat = sameSeatName(member.seat, older.seat);
  const sameParty = Boolean(member.party) && partyKey(member.party) === partyKey(older.party);
  const shortest = Math.min(fullWords(member.name).length, fullWords(older.name).length);
  const ageFits = gap !== null && gap <= (older.won ? 5 : 3);

  if (isRelativesAffidavit(member, older)) return false;
  // Parent and child can share a surname, a seat and a party, so a large age mismatch always rules a match out.
  if (gap !== null && gap > 10) return false;
  if (family && name && sameSeat) return gap === null || gap <= (sameParty || older.won ? 10 : 5);
  if (family && name) {
    // Another seat: "Rajendran, son of Subbarayan" can be two people, so short names need almost exact ages.
    return gap !== null && gap <= (shortest < 2 ? 1 : sameParty ? 5 : 2);
  }
  if (family) return sameSeat && ageFits && nameOverlap(member.name, older.name) >= 0.5;
  if (!name) return false;
  // A wife's affidavit must not pick up her husband's: "Shanta Amrit Lal Meena" and "Amrit Lal Meena".
  if (member.female && soundKey(fullWords(member.name)[0] ?? "") !== soundKey(fullWords(older.name)[0] ?? "")) return false;
  if (family === null) {
    if (sameSeat) return ageFits && (sameParty || shortest >= 2);
    return ageFits && sameParty && nameWords(member.name).length >= 3;
  }
  // The family name is spelt beyond recognition, or is a father's in one year and a husband's in another.
  if (!sameSeat || !(sameParty || member.female) || !(member.female || soundsIdentical(member.name, older.name))) return false;
  return ageFits || Boolean(older.won && sameParty);
}

/** Whether to keep an affidavit MyNeta links to a member. A few of its lists include a stranger. */
export function keepMynetaLink(member, older) {
  const gap = ageGap(member, older);
  if (isRelativesAffidavit(member, older)) return false;
  const name = sameName(member.name, older.name);
  const overlap = nameOverlap(member.name, older.name);
  if (sameFamilyName(member.relative, older.relative)) return overlap > 0 || (gap !== null && gap <= (sameSeatName(member.seat, older.seat) ? 10 : 3));
  return gap === null ? name : (name && gap <= 8) || (overlap > 0 && gap <= 3);
}
