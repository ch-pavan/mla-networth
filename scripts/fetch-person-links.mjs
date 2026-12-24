#!/usr/bin/env node
/**
 * Finds every older affidavit of each sitting member and records it in data/person-links.json.
 *
 * 1. Open the member's current affidavit on MyNeta. If MyNeta has linked the person's other elections, take that list.
 * 2. Otherwise look through the imported archive for the same or a similar name in the same state, open those pages,
 *    and keep only the ones whose age and father's or spouse's name agree.
 * 3. Add affidavits that only MyNeta's re-contest tables link to the member.
 * 4. Check the affidavits the older name-and-seat rule would add, and list the ones that belong to someone else.
 *
 * Parsed pages are kept in work/myneta-person-cache, so a second run only opens what is new.
 * Usage: node scripts/fetch-person-links.mjs [--offline] [--refresh] [--concurrency=12] [--report=file.json]
 */
import { appendFile, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { loadAffidavitRows } from "./lib/affidavit-rows.mjs";
import { createLimiter } from "./lib/archive-generation.mjs";
import {
  archiveNamesMatch,
  collectCandidacyRowsForName,
  findRajyaSabhaArchiveMatch,
  findUniqueWinnerMatch,
  indexRowsByNormalizedName,
  keepProvenRows,
  normalizeConstituencyLabel,
  sameStateAtTheTime,
} from "./lib/archive-person-history.mjs";
import { buildVerifiedAssetHistory } from "../lib/profile-history.ts";
import { ageGap, keepMynetaLink, memberKey, nameOverlap, nameWords, parsePersonComparison, parsePersonPage, samePerson, soundKey } from "./lib/person-links.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const cacheFile = resolve(root, "work/myneta-person-cache/pages.jsonl");
const flag = (name) => process.argv.find((arg) => arg === `--${name}` || arg.startsWith(`--${name}=`));
const readJson = async (path) => JSON.parse(await readFile(resolve(root, path), "utf8"));
const comparisonUrl = (group) => `https://www.myneta.info/compare_profile.php?group_id=${group}`;

await mkdir(dirname(cacheFile), { recursive: true });
if (flag("refresh")) await rm(cacheFile, { force: true });
const cache = new Map((await readFile(cacheFile, "utf8").catch(() => "")).split("\n").filter(Boolean).map((line) => {
  const entry = JSON.parse(line);
  return [entry.url, entry];
}));
const limit = createLimiter(Number(flag("concurrency")?.split("=")[1] ?? 12));
let opened = 0;
let failed = 0;

async function open(url) {
  if (cache.has(url) || flag("offline")) return cache.get(url) ?? null;
  return limit(async () => {
    for (let attempt = 1; attempt <= 4; attempt += 1) {
      try {
        const response = await fetch(url, { headers: { "user-agent": "NetaWorthHistoryBuilder/1.0" }, signal: AbortSignal.timeout(25000) });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const html = await response.text();
        const entry = { url, ...(url.includes("compare_profile") ? { rows: parsePersonComparison(html) } : parsePersonPage(html)) };
        if (!entry.rows?.length && !/Affidavit Information of Candidate/i.test(html)) throw new Error("page has no affidavit");
        cache.set(url, entry);
        await appendFile(cacheFile, `${JSON.stringify(entry)}\n`);
        opened += 1;
        if (opened % 500 === 0) console.log(`Opened ${opened} pages`);
        return entry;
      } catch (error) {
        if (attempt === 4) {
          failed += 1;
          console.warn(`Could not read ${url}: ${error.message}`);
          return null;
        }
        await new Promise((done) => setTimeout(done, 1500 * attempt));
      }
    }
  });
}

const [assembly, lokSabha, rajyaSabha, assemblyWinners, lokSabhaWinners, candidateIndex, rajyaSabhaArchive, recontest] = await Promise.all([
  "adr-sitting-mlas", "lok-sabha-sitting-mps", "rajya-sabha-sitting-mps", "adr-winner-archive", "lok-sabha-winner-archive", "candidates/index", "rajya-sabha-myneta-archive", "adr-recontest-history",
].map((name) => readJson(`public/data/${name}.json`)));

const rows = await loadAffidavitRows({ readJson, candidateIndex, assemblyWinners, lokSabhaWinners, rajyaSabhaArchive });
const comparisonsByState = Map.groupBy(recontest.comparisons, (row) => row.state);
const winnerUrls = new Set([...assemblyWinners.records, ...lokSabhaWinners.records].map((record) => record.candidateUrl));
const rowsByUrl = new Map(rows.map((row) => [row.sourceUrl, row]));
const nameIndex = indexRowsByNormalizedName(rows, (row) => row);
const fullWords = (name) => nameWords(name).filter((word) => word.length > 2);
/** One key per full word, plus one for the whole name run together ("Ravi Kumar" and "Ravikumar"). */
const soundKeys = (name) => new Set([...fullWords(name).map(soundKey), `=${soundKey(nameWords(name).join(""))}`]);
const rowsBySound = new Map();
for (const row of rowsByUrl.values()) {
  for (const key of soundKeys(row.name)) {
    if (!rowsBySound.has(key)) rowsBySound.set(key, []);
    rowsBySound.get(key).push(row);
  }
}

function currentAffidavit(record, chamber) {
  if (record.candidateUrl) return record.candidateUrl;
  if (chamber === "rajya_sabha") return findRajyaSabhaArchiveMatch(record, rajyaSabhaArchive.records)?.candidateUrl ?? null;
  return findUniqueWinnerMatch(record, assemblyWinners.records)?.candidateUrl ?? null;
}

/** Older archive rows worth opening: same state, and either the full name or the same seat with most of the name. */
function lookalikes(record, chamber, currentUrl) {
  const seat = normalizeConstituencyLabel(record.constituency);
  const hits = new Map();
  for (const key of soundKeys(record.name)) {
    for (const row of rowsBySound.get(key) ?? []) hits.set(row, (hits.get(row) ?? 0) + (key[0] === "=" ? 2 : 1));
  }
  const needed = Math.min(2, fullWords(record.name).length);
  return [...hits]
    .filter(([row, count]) => count >= needed || normalizeConstituencyLabel(row.constituency) === seat)
    .map(([row]) => row)
    .filter((row) => row.year < record.electionYear && row.sourceUrl !== currentUrl)
    .filter((row) => chamber === "rajya_sabha" || row.chamber !== "assembly" || sameStateAtTheTime(row, record.state))
    .map((row) => {
      const overlap = nameOverlap(record.name, row.name);
      const sameSeat = normalizeConstituencyLabel(row.constituency) === seat;
      const exact = archiveNamesMatch(record.name, row.name);
      return { row, overlap, worth: (exact ? 2 : 0) + (sameSeat ? 1.5 : 0) + overlap };
    })
    .filter(({ overlap, worth }) => overlap === 1 || worth >= 2.1)
    .sort((left, right) => right.worth - left.worth || right.row.year - left.row.year)
    .slice(0, 10)
    .map(({ row }) => row);
}

const chamberOf = (row) => (/rajya sabha/i.test(row.label) ? "rajya_sabha" : /lok\s*sabha/i.test(row.label) ? "lok_sabha" : /council/i.test(row.label) ? "council" : "assembly");
const report = [];

async function linkMember(record, chamber) {
  let affidavitUrl = currentAffidavit(record, chamber);
  const page = affidavitUrl?.includes("myneta.info") ? await open(affidavitUrl) : null;
  const party = rowsByUrl.get(affidavitUrl)?.party ?? record.party;
  const self = { name: record.name, party, year: record.electionYear, age: page?.age ?? record.age, relative: page?.relative ?? null, seat: record.constituency, female: record.gender === "F" };
  const linked = new Map();
  const notSame = new Set();
  const add = (row, by) => {
    if (row.url === affidavitUrl || !Number.isFinite(row.year) || !Number.isFinite(row.assets) || row.year >= record.electionYear) return;
    if (!linked.has(row.url)) linked.set(row.url, { year: row.year, assets: row.assets, url: row.url, seat: row.seat, chamber: row.chamber, ...(row.byElection && { byElection: true }), ...(winnerUrls.has(row.url) && { won: true }), by });
  };
  const addGroup = async (group) => {
    const comparison = ((await open(comparisonUrl(group)))?.rows ?? []).map((row) => ({ ...row, year: row.year ?? rowsByUrl.get(row.url)?.year ?? null }));
    // MyNeta knows the current affidavit even when the imported archive does not, as with by-elections.
    const current = comparison.find((row) => row.assets === record.assets && row.year === record.electionYear);
    if (!affidavitUrl && current) affidavitUrl = current.url;
    await Promise.all(comparison.map(async (row) => {
      if (row.url === affidavitUrl) return;
      const gap = ageGap(self, row);
      const name = nameOverlap(record.name, row.name);
      if (name < 1 || gap === null || gap > 5) {
        const older = { ...row, relative: (await open(row.url))?.relative };
        const keep = keepMynetaLink(self, older);
        report.push({ kind: keep ? "myneta-kept" : "myneta-dropped", member: record.name, state: record.state, chamber, seat: record.constituency, now: self.year, age: self.age, relative: self.relative, gap, name, older });
        if (!keep) {
          notSame.add(row.url);
          return;
        }
      }
      add({ ...row, chamber: chamberOf(row) }, "myneta");
    }));
  };
  if (page?.group) await addGroup(page.group);

  const byRule = keepProvenRows(
    collectCandidacyRowsForName(nameIndex, record.name).filter((row) => chamber !== "rajya_sabha" || row.chamber === "rajya_sabha"),
    { state: record.state, constituency: record.constituency, party, chamber },
  ).filter((row) => row.sourceUrl !== affidavitUrl && row.year < record.electionYear);
  const toCheck = new Map([...byRule, ...(page?.group ? [] : lookalikes(record, chamber, affidavitUrl))].map((row) => [row.sourceUrl, row]));
  const groups = new Set();
  await Promise.all([...toCheck.values()].map(async (row) => {
    if (linked.has(row.sourceUrl)) return;
    const older = await open(row.sourceUrl);
    if (!older) return;
    // For a by-election winner with no affidavit link yet, MyNeta's list for a namesake settles it when it holds the exact amount.
    const listed = !affidavitUrl && older.group && ((await open(comparisonUrl(older.group)))?.rows ?? []).some((entry) => entry.assets === record.assets && entry.year === record.electionYear);
    const same = listed || samePerson(self, { ...older, name: row.name, year: row.year, seat: row.constituency, party: row.party, won: winnerUrls.has(row.sourceUrl) });
    const ruled = byRule.includes(row);
    if (same) {
      add({ ...row, url: row.sourceUrl, seat: row.constituency }, "checked");
      if (older.group) groups.add(older.group);
    } else if (ruled) notSame.add(row.sourceUrl);
    if (ruled || same) report.push({ kind: `${ruled ? "rule" : "new"}-${same ? "same" : "different"}`, member: record.name, state: record.state, chamber, seat: record.constituency, age: self.age, now: self.year, relative: self.relative, assets: record.assets, listed, party: self.party, older: { name: row.name, party: row.party, won: winnerUrls.has(row.sourceUrl), seat: row.constituency, year: row.year, age: older?.age, relative: older?.relative, assets: row.assets, url: row.sourceUrl } });
  }));
  for (const group of groups) await addGroup(group);

  const chain = chamber === "assembly" ? buildVerifiedAssetHistory({ state: record.state, electionYear: record.electionYear, name: record.name, assets: record.assets, sourceUrl: "" }, comparisonsByState.get(record.state) ?? []) : [];
  for (const point of chain) {
    const [, folder, id] = point.sourceUrl.match(/myneta_folder2=([^&]+).*?&id2=(\d+)/) ?? [];
    if (!folder || [...linked.values()].some((row) => row.assets === point.assets || row.year === point.year)) continue;
    const url = `https://www.myneta.info/${folder}/candidate.php?candidate_id=${id}`;
    const older = await open(url);
    const row = rowsByUrl.get(url);
    if (!older) continue;
    const details = { ...older, name: row?.name ?? record.name, year: row?.year ?? point.year, seat: row?.constituency };
    if (keepMynetaLink(self, details)) add({ url, year: details.year, assets: point.assets, seat: row?.constituency ?? null, chamber }, "myneta");
    else notSame.add(url);
    report.push({ kind: `recontest-${linked.has(url) ? "same" : "different"}`, member: record.name, seat: record.constituency, now: self.year, age: self.age, relative: self.relative, older: { ...details, seat: row?.constituency, assets: point.assets, url } });
  }

  return { affidavitUrl, linked: [...linked.values()].sort((left, right) => left.year - right.year || left.assets - right.assets), notSame: [...notSame].filter((url) => !linked.has(url)) };
}

const members = {};
for (const [chamber, snapshot] of [["assembly", assembly], ["lok_sabha", lokSabha], ["rajya_sabha", rajyaSabha]]) {
  const entries = await Promise.all(snapshot.records.map(async (record) => [memberKey(record), await linkMember(record, chamber)]));
  members[chamber] = Object.fromEntries(entries);
  if (Object.keys(members[chamber]).length !== snapshot.records.length) throw new Error(`Two ${chamber} members share a key`);
}

const all = Object.values(members).flatMap((house) => Object.values(house));
const meta = {
  checkedOn: new Date().toISOString().slice(0, 10),
  members: all.length,
  withOlderAffidavit: all.filter((entry) => entry.linked.length).length,
  linkedByMyneta: all.flatMap((entry) => entry.linked).filter((row) => row.by === "myneta").length,
  linkedByAgeAndFamilyName: all.flatMap((entry) => entry.linked).filter((row) => row.by === "checked").length,
  belongToSomeoneElse: all.flatMap((entry) => entry.notSame).length,
};
if (flag("report")) await writeFile(flag("report").split("=")[1], JSON.stringify(report));
if (failed) throw new Error(`${failed} pages could not be read, so data/person-links.json was not written. Run this again.`);
await writeFile(resolve(root, "data/person-links.json"), `${JSON.stringify({ meta, members })}\n`);
console.log(meta, `opened ${opened} pages`);
