#!/usr/bin/env node
/**
 * Bring the three sitting-member snapshots up to date with data/seat-changes.json:
 * deaths, resignations, disqualifications and by-elections since each source was published.
 * Run it after extracting or rebuilding a snapshot. Running it twice changes nothing.
 */
import { readFile } from "node:fs/promises";
import { writeJsonAtomic } from "./lib/archive-generation.mjs";

const { asOf, houses } = JSON.parse(await readFile("data/seat-changes.json", "utf8"));

function byElectionRecord(change) {
  const { electionDate, candidateId, ...person } = change.replacement;
  return {
    rank: null,
    state: change.state,
    electionYear: Number(electionDate.slice(0, 4)),
    electionType: "by-election",
    electionDate,
    recordType: "by_election_winner",
    constituency: change.constituency,
    name: person.name,
    party: person.party,
    age: person.age,
    gender: null,
    assets: person.assets,
    liabilities: person.liabilities,
    criminalCases: person.criminalCases,
    seriousCriminalCases: null,
    education: person.education,
    panDeclared: null,
    chamber: "lok_sabha",
    electionFolder: "LokSabha2024",
    candidateId,
    candidateUrl: `https://www.myneta.info/LokSabha2024/candidate.php?candidate_id=${candidateId}`,
  };
}

for (const [house, { file, meta, changes }] of Object.entries(houses)) {
  const snapshot = JSON.parse(await readFile(file, "utf8"));
  let applied = 0;
  for (const change of changes) {
    const label = `${change.name}, ${change.constituency}, ${change.state}`;
    if (change.replacement && house !== "lok_sabha") throw new Error(`${label}: only Lok Sabha replacements are supported`);
    const atSeat = (name) => snapshot.records.filter((record) => (
      record.state === change.state && record.constituency === change.constituency && record.name === name
    ));
    const leaving = atSeat(change.name);
    if (leaving.length > 1) throw new Error(`${label}: matches ${leaving.length} records`);
    if (leaving.length === 0) {
      const settled = change.replacement
        ? atSeat(change.replacement.name).length === 1
        : house === "rajya_sabha" || !snapshot.records.some((record) => record.state === change.state && record.constituency === change.constituency);
      if (!settled) throw new Error(`${label}: not in ${file}, and someone else holds the seat. Remove the entry if a newer source already covers it.`);
      continue;
    }
    snapshot.records.splice(snapshot.records.indexOf(leaving[0]), 1);
    applied += 1;
    if (change.replacement) {
      snapshot.records.push(byElectionRecord(change));
    } else if (change.successorWithoutAffidavit) {
      snapshot.meta.affidavitsUnavailable += 1;
    } else {
      snapshot.meta.vacantSeats = (snapshot.meta.vacantSeats ?? 0) + 1;
      if (snapshot.meta.sittingMps) snapshot.meta.sittingMps -= 1;
    }
  }
  if (applied === 0) {
    console.log(`${house}: already up to date`);
    continue;
  }
  snapshot.records.sort((left, right) => right.assets - left.assets || (left.rank ?? 0) - (right.rank ?? 0));
  snapshot.records = snapshot.records.map((record, index) => ({ ...record, rank: index + 1 }));
  Object.assign(snapshot.meta, meta, { recordCount: snapshot.records.length, seatsCheckedOn: asOf });
  if (snapshot.meta.analyzedRecords) snapshot.meta.analyzedRecords = snapshot.records.length;
  await writeJsonAtomic(file, snapshot);
  console.log(`${house}: applied ${applied} changes, ${snapshot.records.length} records`);
}
