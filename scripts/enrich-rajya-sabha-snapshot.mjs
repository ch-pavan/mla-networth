#!/usr/bin/env node
/**
 * ADR's Rajya Sabha appendix has no liabilities, case counts or education.
 * Fill them from the member's MyNeta affidavit, only when that affidavit
 * declares exactly the same total assets as the ADR row.
 */
import { readFile } from "node:fs/promises";
import { writeJsonAtomic } from "./lib/archive-generation.mjs";
import { findRajyaSabhaArchiveMatch } from "./lib/archive-person-history.mjs";

const file = "public/data/rajya-sabha-sitting-mps.json";
const snapshot = JSON.parse(await readFile(file, "utf8"));
const archive = JSON.parse(await readFile("public/data/rajya-sabha-myneta-archive.json", "utf8"));

let matched = 0;
for (const record of snapshot.records) {
  const match = findRajyaSabhaArchiveMatch(record, archive.records);
  if (!match || match.assets !== record.assets) continue;
  matched += 1;
  record.candidateUrl = match.candidateUrl;
  if (record.liabilities === null && (match.liabilitiesStatus === "parsed" || match.liabilitiesStatus === "nil")) {
    record.liabilities = match.liabilities ?? 0;
  }
  if (Number.isInteger(match.criminalCases)) record.criminalCases = match.criminalCases;
  if (match.education) record.education = match.education;
}
snapshot.meta.affidavitMatches = matched;
await writeJsonAtomic(file, snapshot);
console.log({ records: snapshot.records.length, matched });
