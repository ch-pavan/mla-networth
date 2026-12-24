#!/usr/bin/env node
/** Writes one small JSON file per house and state for the server-rendered profile pages. */
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { toMapStateName } from "../lib/geo-names.ts";
import { selectAssetHistory } from "../lib/profile-history.ts";
import { HOUSE_SEGMENT, profilePath, profileSlug, slugify } from "../lib/profile-url.ts";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = resolve(root, "data/profiles");
const readJson = async (path) => JSON.parse(await readFile(resolve(root, path), "utf8"));

const [assembly, lokSabha, rajyaSabha, histories, recontest] = await Promise.all([
  readJson("public/data/adr-sitting-mlas.json"),
  readJson("public/data/lok-sabha-sitting-mps.json"),
  readJson("public/data/rajya-sabha-sitting-mps.json"),
  readJson("public/data/sitting-mla-asset-histories.json"),
  readJson("public/data/adr-recontest-history.json"),
]);

const comparisonsByState = Map.groupBy(recontest.comparisons, (row) => row.state);
const seen = new Map();
const index = [];

await rm(outDir, { recursive: true, force: true });

for (const [chamber, snapshot] of [["assembly", assembly], ["lok_sabha", lokSabha], ["rajya_sabha", rajyaSabha]]) {
  const segment = HOUSE_SEGMENT[chamber];
  const byState = new Map();

  for (const record of snapshot.records) {
    const path = profilePath({ chamber, ...record });
    if (seen.has(path)) throw new Error(`Two people share ${path}: ${seen.get(path)} and ${record.name}`);
    seen.set(path, record.name);

    const trail = histories[chamber]?.[String(record.rank)];
    if (trail && trail.name !== record.name) {
      throw new Error(`Asset history ${chamber}/${record.rank} belongs to ${trail.name}, not ${record.name}. Run npm run data:sitting-histories first.`);
    }
    const affidavit = record.candidateUrl
      ?? (trail?.winnerCandidateId ? trail.points.find((point) => point.candidateId === trail.winnerCandidateId && point.assets === record.assets)?.sourceUrl : undefined);
    const history = selectAssetHistory(
      { state: record.state, electionYear: record.electionYear, name: record.name, assets: record.assets, sourceUrl: affidavit ?? snapshot.meta.sourceUrl },
      chamber === "assembly" ? comparisonsByState.get(record.state) ?? [] : [],
      trail?.points,
    );

    const state = toMapStateName(record.state);
    if (!byState.has(state)) byState.set(state, []);
    byState.get(state).push({
      slug: profileSlug({ chamber, ...record }),
      name: record.name,
      party: record.party,
      constituency: chamber === "rajya_sabha" ? null : record.constituency,
      year: record.electionYear,
      byElectionDate: record.electionType === "by-election" ? record.electionDate : null,
      termTo: record.termTo ?? null,
      age: record.age,
      gender: record.gender || null,
      assets: record.assets,
      liabilities: record.liabilities,
      cases: record.criminalCases,
      seriousCases: record.seriousCriminalCases,
      education: record.education || null,
      panDeclared: record.panDeclared,
      rank: record.rank,
      affidavitUrl: affidavit ?? null,
      ...(record.note && { note: record.note }),
      history: history.map((point) => [point.year, point.assets, point.sourceUrl]),
    });
  }

  await mkdir(resolve(outDir, segment), { recursive: true });
  for (const [state, people] of [...byState].sort(([left], [right]) => left.localeCompare(right))) {
    people.sort((left, right) => left.rank - right.rank);
    const slug = slugify(state);
    await writeFile(resolve(outDir, segment, `${slug}.json`), `${JSON.stringify({ state, people })}\n`);
    index.push({
      house: segment,
      state,
      slug,
      count: people.length,
      totalAssets: people.reduce((sum, person) => sum + person.assets, 0),
      top: { name: people[0].name, slug: people[0].slug, assets: people[0].assets },
    });
  }
}

const sources = Object.fromEntries([["mla", assembly], ["lok-sabha", lokSabha], ["rajya-sabha", rajyaSabha]].map(
  ([segment, { meta }]) => [segment, { count: meta.recordCount, published: meta.published, sourceUrl: meta.sourceUrl }],
));
await writeFile(resolve(outDir, "index.json"), `${JSON.stringify({ sources, states: index })}\n`);
console.log(`Wrote ${seen.size} profiles across ${index.length} files`);
