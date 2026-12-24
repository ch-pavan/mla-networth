#!/usr/bin/env node
/**
 * Bring the three sitting-member snapshots up to date with data/seat-changes.json:
 * deaths, resignations, disqualifications, by-elections and party switches since each source was published.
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

/** Rajya Sabha rows keep the shape of ADR's appendix. Assets are the rupee totals on the affidavit. */
function rajyaSabhaRecord(change) {
  const { name, party, age, gender, termFrom, termTo, movableAssets, immovableAssets, liabilities, criminalCases, education, candidateUrl, note } = change.replacement;
  return {
    rank: null,
    name,
    state: change.state,
    term: `(${termFrom}-${termTo})`,
    termFrom,
    termTo,
    electionYear: termFrom,
    party,
    age,
    gender,
    movableAssets,
    immovableAssets,
    assets: movableAssets + immovableAssets,
    liabilities,
    criminalCases,
    seriousCriminalCases: null,
    education,
    panDeclared: true,
    constituency: "Rajya Sabha",
    chamber: "rajya_sabha",
    candidateUrl,
    ...(note && { note }),
  };
}

const REPLACEMENTS = { lok_sabha: byElectionRecord, rajya_sabha: rajyaSabhaRecord };

for (const [house, { file, meta, changes, partyChanges = [] }] of Object.entries(houses)) {
  const snapshot = JSON.parse(await readFile(file, "utf8"));
  let applied = 0;
  for (const change of changes) {
    const label = `${change.name}, ${change.constituency}, ${change.state}`;
    if (change.replacement && !REPLACEMENTS[house]) throw new Error(`${label}: replacements are not supported for ${house}`);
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
      snapshot.records.push(REPLACEMENTS[house](change));
    } else if (change.successorWithoutAffidavit) {
      snapshot.meta.affidavitsUnavailable += 1;
    } else {
      snapshot.meta.vacantSeats = (snapshot.meta.vacantSeats ?? 0) + 1;
      if (snapshot.meta.sittingMps) snapshot.meta.sittingMps -= 1;
    }
  }
  for (const { from, to, members } of partyChanges) {
    for (const member of members) {
      const record = snapshot.records.find((entry) => entry.state === member.state && entry.constituency === member.constituency && entry.name === member.name);
      if (!record) throw new Error(`${member.name}, ${member.constituency}, ${member.state}: not in ${file}`);
      if (record.party === to) continue;
      if (record.party !== from) throw new Error(`${member.name}: expected ${from}, found ${record.party}`);
      Object.assign(record, { party: to, electedParty: from });
      applied += 1;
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
