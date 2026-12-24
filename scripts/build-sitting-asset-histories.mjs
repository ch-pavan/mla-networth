#!/usr/bin/env node
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  buildSittingHistoryEntry,
  collectCandidacyRowsForName,
  findRajyaSabhaArchiveMatch,
  findUniqueWinnerMatch,
  indexRowsByNormalizedName,
  keepProvenRows,
  normalizeArchiveName,
} from "./lib/archive-person-history.mjs";
import {
  createLimiter,
  parseCandidateProfileMoney,
} from "./lib/archive-generation.mjs";
import { loadAffidavitRows } from "./lib/affidavit-rows.mjs";
import { memberKey } from "./lib/person-links.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const outPath = resolve(root, "public/data/sitting-mla-asset-histories.json");

async function readJson(relativePath) {
  return JSON.parse(await readFile(resolve(root, relativePath), "utf8"));
}

async function enrichMaskedLokSabhaWinners(winnerRecords, neededNames) {
  const limit = createLimiter(6);
  let enriched = 0;
  const tasks = winnerRecords
    .filter((record) => (
      neededNames.has(normalizeArchiveName(record.name))
      && record.assetsStatus === "masked"
      && record.candidateUrl
    ))
    .map((record) => limit(async () => {
      try {
        const response = await fetch(record.candidateUrl, {
          headers: { "user-agent": "NetaWorthHistoryBuilder/1.0" },
          signal: AbortSignal.timeout(20000),
        });
        if (!response.ok) return;
        const html = await response.text();
        const money = parseCandidateProfileMoney(html);
        if (money.assets.status === "parsed" && typeof money.assets.value === "number") {
          record.assets = money.assets.value;
          record.assetsStatus = "parsed";
          record.assetsSource = "candidate-profile";
          enriched += 1;
        }
      } catch {
        // Keep masked; trail simply omits that year.
      }
    }));
  await Promise.all(tasks);
  return enriched;
}

function affidavitAnchor(url) {
  const [, electionFolder, candidateId] = url.match(/myneta\.info\/([^/]+)\/candidate\.php\?candidate_id=(\d+)/) ?? [];
  return { electionFolder: electionFolder ?? null, candidateId: candidateId ? Number(candidateId) : null, candidateUrl: url };
}

function buildChamberHistories({
  snapshotRecords,
  resolveAnchor,
  nameIndex,
  links,
  chamber,
  fallbackSourceUrl,
}) {
  const out = {};
  let multiYear = 0;
  let singleYear = 0;
  let skippedUnsafe = 0;
  let skippedNoWinner = 0;
  let unchecked = 0;

  for (const record of snapshotRecords) {
    if (typeof record.assets !== "number" || !Number.isFinite(record.electionYear)) continue;
    const checked = links[memberKey(record)];
    const winnerMatch = resolveAnchor(record) ?? (checked?.affidavitUrl ? affidavitAnchor(checked.affidavitUrl) : checked?.linked.length ? {} : null);
    if (!winnerMatch) {
      skippedNoWinner += 1;
      continue;
    }
    let candidacyRows;
    if (checked) {
      const normalizedName = normalizeArchiveName(record.name);
      candidacyRows = checked.linked.map((row) => ({ ...row, ...affidavitAnchor(row.url), normalizedName, constituency: row.seat, sourceUrl: row.url }));
    } else {
      // Someone who joined after the last npm run data:person-links: fall back to matching by name and seat.
      unchecked += 1;
      candidacyRows = collectCandidacyRowsForName(nameIndex, record.name);
      if (chamber === "rajya_sabha") candidacyRows = candidacyRows.filter((row) => row.chamber === "rajya_sabha");
      candidacyRows = keepProvenRows(candidacyRows, {
        state: record.state,
        constituency: record.constituency,
        // The party on the winning affidavit; the snapshot party can be a later switch.
        party: winnerMatch.party ?? record.party,
        chamber,
      });
    }
    const entry = buildSittingHistoryEntry({
      snapshotRecord: record,
      winnerMatch,
      candidacyRows,
      chamber,
      fallbackSourceUrl,
    });
    if (!entry) {
      skippedUnsafe += 1;
      continue;
    }
    out[String(record.rank)] = entry;
    if (entry.points.length > 1) multiYear += 1;
    else singleYear += 1;
  }

  if (unchecked) console.warn(`${unchecked} ${chamber} members are not in data/person-links.json. Run npm run data:person-links.`);
  return { out, multiYear, singleYear, skippedUnsafe, skippedNoWinner };
}

async function main() {
  const [
    snapshot,
    mpSnapshot,
    rsSnapshot,
    assemblyWinners,
    lokSabhaWinners,
    candidateIndex,
    rajyaSabhaArchive,
    personLinks,
  ] = await Promise.all([
    readJson("public/data/adr-sitting-mlas.json"),
    readJson("public/data/lok-sabha-sitting-mps.json"),
    readJson("public/data/rajya-sabha-sitting-mps.json"),
    readJson("public/data/adr-winner-archive.json"),
    readJson("public/data/lok-sabha-winner-archive.json"),
    readJson("public/data/candidates/index.json"),
    readJson("public/data/rajya-sabha-myneta-archive.json").catch(() => ({ records: [] })),
    readJson("data/person-links.json"),
  ]);

  const lsNames = new Set(
    (mpSnapshot.records ?? [])
      .filter((record) => typeof record.assets === "number")
      .map((record) => normalizeArchiveName(record.name)),
  );
  const enrichedMasked = await enrichMaskedLokSabhaWinners(lokSabhaWinners.records ?? [], lsNames);
  console.log(`Enriched masked Lok Sabha winner assets from profiles: ${enrichedMasked}`);

  const rsArchiveRecords = rajyaSabhaArchive.records ?? [];
  const candidacyRows = await loadAffidavitRows({ readJson, candidateIndex, assemblyWinners, lokSabhaWinners, rajyaSabhaArchive });

  const nameIndex = indexRowsByNormalizedName(candidacyRows, (row) => row);

  const assembly = buildChamberHistories({
    snapshotRecords: snapshot.records ?? [],
    resolveAnchor: (record) => {
      const winnerMatch = findUniqueWinnerMatch(record, assemblyWinners.records ?? []);
      if (winnerMatch) return winnerMatch;
      if (record.electionFolder && record.candidateId) {
        return {
          electionFolder: record.electionFolder,
          candidateId: record.candidateId,
          candidateUrl: record.candidateUrl,
        };
      }
      return null;
    },
    nameIndex,
    links: personLinks.members.assembly,
    chamber: "assembly",
    fallbackSourceUrl: "https://adrindia.org/sites/default/files/Analysis_of_Sitting_MLAs_from_28_State_Assemblies_and_3_Union_Territories_of_India_2026_English.pdf",
  });

  const lokSabha = buildChamberHistories({
    snapshotRecords: mpSnapshot.records ?? [],
    resolveAnchor: (record) => {
      const winnerMatch = findUniqueWinnerMatch(record, lokSabhaWinners.records ?? []);
      if (winnerMatch) return winnerMatch;
      if (record.electionFolder && record.candidateId) {
        return {
          electionFolder: record.electionFolder,
          candidateId: record.candidateId,
          candidateUrl: record.candidateUrl,
        };
      }
      return null;
    },
    nameIndex,
    links: personLinks.members.lok_sabha,
    chamber: "lok_sabha",
    fallbackSourceUrl: "https://www.myneta.info/LokSabha2024/index.php",
  });

  const rajyaSabha = buildChamberHistories({
    snapshotRecords: rsSnapshot.records ?? [],
    resolveAnchor: (record) => {
      const match = findRajyaSabhaArchiveMatch(record, rsArchiveRecords);
      if (match) {
        return {
          electionFolder: match.electionFolder || "rajsab09aff",
          candidateId: match.candidateId,
          candidateUrl: match.candidateUrl,
        };
      }
      // Still emit a single-point ADR trail when MyNeta has no match.
      return {
        electionFolder: "rajsab09aff",
        candidateUrl: "https://www.myneta.info/rajsab09aff/",
      };
    },
    nameIndex,
    links: personLinks.members.rajya_sabha,
    chamber: "rajya_sabha",
    fallbackSourceUrl: rsSnapshot.meta?.sourceUrl || "https://www.myneta.info/rajsab09aff/",
  });

  const payload = {
    meta: {
      title: "Sitting MLA, Lok Sabha and Rajya Sabha affidavit trails from imported MyNeta archives",
      source: "MyNeta candidate + winner + rajsab09aff archives, anchored to ADR/sitting snapshots",
      generatedAt: new Date().toISOString(),
      assemblyRecords: Object.keys(assembly.out).length,
      assemblyMultiYearRecords: assembly.multiYear,
      assemblySingleYearRecords: assembly.singleYear,
      assemblySkippedNoWinner: assembly.skippedNoWinner,
      assemblySkippedUnsafe: assembly.skippedUnsafe,
      lokSabhaRecords: Object.keys(lokSabha.out).length,
      lokSabhaMultiYearRecords: lokSabha.multiYear,
      lokSabhaSingleYearRecords: lokSabha.singleYear,
      lokSabhaSkippedNoWinner: lokSabha.skippedNoWinner,
      lokSabhaSkippedUnsafe: lokSabha.skippedUnsafe,
      lokSabhaMaskedProfilesEnriched: enrichedMasked,
      rajyaSabhaRecords: Object.keys(rajyaSabha.out).length,
      rajyaSabhaMultiYearRecords: rajyaSabha.multiYear,
      rajyaSabhaSingleYearRecords: rajyaSabha.singleYear,
      rajyaSabhaSkippedNoWinner: rajyaSabha.skippedNoWinner,
      rajyaSabhaSkippedUnsafe: rajyaSabha.skippedUnsafe,
      rajyaSabhaArchiveRecords: rsArchiveRecords.length,
      note: "An older affidavit joins a trail when MyNeta itself lists it as the same person's, or when the name, age and father's or spouse's name on both affidavits agree. See data/person-links.json. Rajya Sabha affidavits use the year the term began. When one person filed twice in a year, the current seat is preferred, then the current house; otherwise that year is left out.",
    },
    assembly: assembly.out,
    lok_sabha: lokSabha.out,
    rajya_sabha: rajyaSabha.out,
  };

  await mkdir(dirname(outPath), { recursive: true });
  await writeFile(outPath, `${JSON.stringify(payload)}\n`);
  console.log(`Wrote ${outPath}`);
  console.log(payload.meta);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
