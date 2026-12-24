/** Every imported affidavit, from the candidate, winner and Rajya Sabha archives, in one shape. */
import { normalizeArchiveName, normalizeConstituencyLabel } from "./archive-person-history.mjs";

function mapCandidateRow(record, election) {
  const assets = typeof record.assets === "number"
    ? record.assets
    : record.assetsStatus === "nil"
      ? 0
      : null;
  if (assets === null) return null;
  return {
    normalizedName: normalizeArchiveName(record.name),
    name: record.name,
    party: record.party,
    year: record.electionYear ?? election.electionYear,
    assets,
    sourceUrl: record.candidateUrl,
    state: election.state === "Lok Sabha" ? (record.state || election.state) : election.state,
    constituency: record.baseConstituency || record.constituency,
    chamber: election.state === "Lok Sabha" || record.chamber === "lok_sabha" ? "lok_sabha" : "assembly",
    electionFolder: election.electionFolder,
    candidateId: record.candidateId,
    electionState: election.state,
  };
}

function mapWinnerRow(record, chamber) {
  if (typeof record.assets !== "number") return null;
  return {
    normalizedName: normalizeArchiveName(record.name),
    name: record.name,
    party: record.party,
    year: record.electionYear,
    assets: record.assets,
    sourceUrl: record.candidateUrl,
    state: record.state,
    constituency: record.baseConstituency || record.constituency,
    chamber,
    electionFolder: record.electionFolder,
    candidateId: record.candidateId,
    electionState: chamber === "lok_sabha" ? "Lok Sabha" : record.state,
  };
}

function mapRajyaSabhaArchiveRow(record) {
  if (typeof record.assets !== "number" || !Number.isFinite(record.year)) return null;
  return {
    normalizedName: normalizeArchiveName(record.name),
    name: record.name,
    party: record.party,
    year: record.year,
    assets: record.assets,
    sourceUrl: record.candidateUrl,
    state: record.state,
    constituency: "Rajya Sabha",
    chamber: "rajya_sabha",
    electionFolder: record.electionFolder || "rajsab09aff",
    candidateId: record.candidateId,
    electionState: record.state,
  };
}

export async function loadAffidavitRows({ readJson, candidateIndex, assemblyWinners, lokSabhaWinners, rajyaSabhaArchive }) {
  const seatStates = new Map();
  for (const record of lokSabhaWinners.records ?? []) {
    const seat = normalizeConstituencyLabel(record.baseConstituency || record.constituency);
    if (!seatStates.has(seat)) seatStates.set(seat, new Set());
    seatStates.get(seat).add(record.state);
  }
  const lokSabhaState = (seat) => {
    const states = seatStates.get(normalizeConstituencyLabel(seat));
    return states?.size === 1 ? [...states][0] : null;
  };

  const candidacyRows = [];
  for (const state of candidateIndex.states) {
    for (const election of state.elections) {
      const file = String(election.file || "").replace(/^\//, "");
      const shard = await readJson(file.startsWith("public/") ? file : `public/${file}`);
      for (const record of shard.records ?? []) {
        const mapped = mapCandidateRow(record, election);
        if (mapped?.state === "Lok Sabha") mapped.state = lokSabhaState(mapped.constituency);
        if (mapped) candidacyRows.push(mapped);
      }
    }
  }

  for (const record of assemblyWinners.records ?? []) {
    const mapped = mapWinnerRow(record, "assembly");
    if (mapped) candidacyRows.push(mapped);
  }
  for (const record of lokSabhaWinners.records ?? []) {
    const mapped = mapWinnerRow(record, "lok_sabha");
    if (mapped) candidacyRows.push(mapped);
  }

  for (const record of rajyaSabhaArchive.records ?? []) {
    const mapped = mapRajyaSabhaArchiveRow(record);
    if (mapped) candidacyRows.push(mapped);
  }

  return candidacyRows;
}
