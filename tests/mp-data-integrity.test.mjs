import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { stripTypeScriptTypes } from "node:module";
import test from "node:test";

const json = (relative) => readFile(new URL(relative, import.meta.url), "utf8").then(JSON.parse);

const seatKey = ({ state, constituency, name }) => `${state}|${constituency}|${name}`;

test("every recorded seat change is applied, dated and sourced", async () => {
  const { asOf, houses } = await json("../data/seat-changes.json");
  for (const { file, changes, partyChanges = [] } of Object.values(houses)) {
    const snapshot = await json(`../${file}`);
    const members = new Set(snapshot.records.map(seatKey));
    assert.equal(snapshot.meta.seatsCheckedOn, asOf, `${file}: run npm run data:seat-changes`);
    for (const change of changes) {
      assert.ok(!members.has(seatKey(change)), `${change.name} no longer holds ${change.constituency}`);
      assert.ok(change.reason && /^\d{4}-\d{2}(-\d{2})?$/.test(change.date) && change.date <= asOf, change.name);
      assert.match(change.sourceUrl, /^https:\/\//);
      if (change.replacement) assert.ok(members.has(seatKey({ ...change, name: change.replacement.name })), change.replacement.name);
    }
    for (const change of partyChanges) {
      assert.ok(change.reason && /^\d{4}-\d{2}(-\d{2})?$/.test(change.date) && change.date <= asOf, change.to);
      assert.match(change.sourceUrl, /^https:\/\//);
      for (const member of change.members) {
        const record = snapshot.records.find((entry) => seatKey(entry) === seatKey(member));
        assert.deepEqual([record?.party, record?.electedParty], [change.to, change.from], member.name);
      }
    }
  }
});

test("Lok Sabha snapshot is the 2024 winners plus reviewed seat changes", async () => {
  const [snapshot, candidates, winnerArchive, seatChanges] = await Promise.all([
    json("../public/data/lok-sabha-sitting-mps.json"),
    json("../public/data/candidates/loksabha2024.json"),
    json("../public/data/lok-sabha-winner-archive.json"),
    json("../data/seat-changes.json"),
  ]);
  const changes = seatChanges.houses.lok_sabha.changes;
  const replacements = new Map(changes.filter((change) => change.replacement).map((change) => [change.replacement.candidateId, change]));
  const candidatesById = new Map(candidates.records.map((record) => [record.candidateId, record]));
  const expectedWinnerIds = winnerArchive.records
    .filter((record) => record.electionYear === 2024 && record.electionType !== "by-election")
    .filter((record) => !changes.some((change) => change.name === record.name && change.constituency === (record.baseConstituency || record.constituency)))
    .map((record) => record.candidateId)
    .concat([...replacements.keys()])
    .sort((left, right) => left - right);

  assert.equal(snapshot.meta.datasetType, "sitting_mps");
  assert.equal(snapshot.meta.recordCount, 539);
  assert.equal(snapshot.meta.recordCount + snapshot.meta.vacantSeats, snapshot.meta.totalSeats);
  assert.equal(snapshot.meta.candidateArchiveCrossCheckComplete, true);
  assert.equal(snapshot.records.length, 539);
  assert.equal(new Set(snapshot.records.map((record) => record.candidateId)).size, 539);
  assert.deepEqual(snapshot.records.map((record) => record.candidateId).sort((left, right) => left - right), expectedWinnerIds);
  assert.deepEqual(snapshot.records.map((record) => record.rank), Array.from({ length: 539 }, (_, index) => index + 1));
  const seatKeys = snapshot.records.map((record) => `${record.state}|${record.constituency.toUpperCase().replace(/\s+/g, " ").trim()}`);
  assert.equal(new Set(seatKeys).size, 539, "every MP must occupy one unique state/PC pair");

  for (const record of snapshot.records) {
    const change = replacements.get(record.candidateId);
    if (change) {
      assert.deepEqual([record.electionType, record.recordType, record.electionDate], ["by-election", "by_election_winner", change.replacement.electionDate]);
      assert.equal(record.electionYear, Number(change.replacement.electionDate.slice(0, 4)));
      for (const field of ["name", "party", "age", "assets", "liabilities", "criminalCases", "education"]) assert.equal(record[field], change.replacement[field], `${record.name}: ${field}`);
      continue;
    }
    const candidate = candidatesById.get(record.candidateId);
    assert.ok(candidate, `candidate ${record.candidateId} must exist in the complete shard`);
    assert.equal(record.electionYear, 2024);
    assert.equal(record.electionType, "general");
    assert.equal(record.recordType, "general_election_winner");
    assert.equal(record.assets, candidate.assets);
    assert.equal(record.liabilities, candidate.liabilities);
    assert.equal(record.criminalCases, candidate.criminalCases);
    assert.equal(record.education, candidate.education);
    assert.equal(record.name, candidate.name);
    assert.equal(record.electedParty ?? record.party, candidate.party);
    assert.equal(record.candidateUrl, candidate.candidateUrl);
    assert.ok(record.age === null || (Number.isInteger(record.age) && record.age >= 25));
    assert.equal(record.seriousCriminalCases, null);
    assert.equal(record.panDeclared, null);
  }
  assert.ok(snapshot.records.every((record, index) => index === 0 || snapshot.records[index - 1].assets >= record.assets));
});

test("Rajya Sabha snapshot preserves report scope and unknown values", async () => {
  const snapshot = await json("../public/data/rajya-sabha-sitting-mps.json");
  assert.deepEqual(
    {
      asOf: snapshot.meta.asOf,
      published: snapshot.meta.published,
      sittingMps: snapshot.meta.sittingMps,
      analyzedRecords: snapshot.meta.analyzedRecords,
      recordCount: snapshot.meta.recordCount,
      vacantSeats: snapshot.meta.vacantSeats,
      affidavitsUnavailable: snapshot.meta.affidavitsUnavailable,
    },
    {
      asOf: "2026-11",
      published: "2026-11-02",
      sittingMps: 232,
      analyzedRecords: 229,
      recordCount: 229,
      vacantSeats: 1,
      affidavitsUnavailable: 3,
    },
  );
  assert.equal(snapshot.records.length, 229);
  // Totals printed in ADR's November 2026 report (₹26,508 crore), less the two members removed by data/seat-changes.json and before the one it adds.
  assert.equal(Math.floor(snapshot.records.filter((record) => record.name !== "Hardeep Singh Puri").reduce((sum, record) => sum + record.assets, 0) / 1e7), 26498);
  assert.equal(snapshot.records.filter((record) => record.assets > 1e9).length, 32);
  assert.ok(snapshot.meta.affidavitMatches >= 200);
  // Fields copied from MyNeta exist only on rows whose affidavit matched exactly.
  assert.ok(snapshot.records.every((record) => record.candidateUrl || record.criminalCases === null));
  assert.ok(snapshot.records.every((record) => record.seriousCriminalCases === null));
  assert.deepEqual(snapshot.records.map((record) => record.rank), Array.from({ length: 229 }, (_, index) => index + 1));
  assert.ok(snapshot.records.every((record, index) => index === 0 || snapshot.records[index - 1].assets >= record.assets));
  assert.ok(!snapshot.records.some((record) => ["Chattisgarh", "Jammu And Kashmir", "NCT Of Delhi"].includes(record.state)));
  assert.ok(snapshot.records.some((record) => record.state === "Chhattisgarh"));
  assert.ok(snapshot.records.some((record) => record.state === "Jammu and Kashmir"));
  assert.ok(snapshot.records.some((record) => record.state === "Delhi"));
});

test("reviewed Mumbai parliamentary overrides do not conflate south-central seats", async () => {
  const [matches, matchIndex, topo] = await Promise.all([
    json("../public/data/geo/pc-matches.json"),
    json("../public/data/geo/pc-match-index.json"),
    json("../public/data/geo/pc/india.json"),
  ]);
  const southCentral = matches.matches["Maharashtra|MUMBAI SOUTH CENTRAL"];
  const south = matches.matches["Maharashtra|MUMBAI SOUTH"];
  assert.deepEqual([southCentral.geoName, southCentral.pcNo], ["Mumbai South Central", 30]);
  assert.deepEqual([south.geoName, south.pcNo], ["Mumbai South", 31]);
  assert.equal(matchIndex.byKey["Maharashtra|MUMBAI SOUTH CENTRAL"], "Mumbai South Central");
  assert.equal(matchIndex.byKey["Maharashtra|MUMBAI SOUTH"], "Mumbai South");
  assert.notEqual(matchIndex.byKey["Maharashtra|MUMBAI SOUTH CENTRAL"], matchIndex.byKey["Maharashtra|MUMBAI NORTH CENTRAL"]);

  const layer = topo.objects[Object.keys(topo.objects)[0]];
  const maharashtra = layer.geometries.filter((geometry) => geometry.properties?.st_name === "Maharashtra");
  assert.equal(maharashtra.find((geometry) => geometry.properties?.pc_no === 30)?.properties?.pc_name, "Mumbai South Central");
  assert.equal(maharashtra.find((geometry) => geometry.properties?.pc_no === 31)?.properties?.pc_name, "Mumbai South");
});

test("Lok Sabha members and vacant seats together cover all 543 parliamentary boundaries", async () => {
  const [snapshot, seatChanges, topo] = await Promise.all([
    json("../public/data/lok-sabha-sitting-mps.json"),
    json("../data/seat-changes.json"),
    json("../public/data/geo/pc/india.json"),
  ]);
  const canonicalState = (state) => ({
    "Jammu & Kashmir": "Jammu and Kashmir",
    Orissa: "Odisha",
    "Andaman & Nicobar": "Andaman and Nicobar Islands",
    "Dadra & Nagar Haveli": "Dadra and Nagar Haveli and Daman and Diu",
    "Daman & Diu": "Dadra and Nagar Haveli and Daman and Diu",
  })[state] ?? state;
  const countByState = (values) => values.reduce((counts, state) => {
    const canonical = canonicalState(state);
    counts.set(canonical, (counts.get(canonical) ?? 0) + 1);
    return counts;
  }, new Map());
  const vacant = seatChanges.houses.lok_sabha.changes.filter((change) => !change.replacement);
  const seatCounts = countByState([...snapshot.records, ...vacant].map((record) => record.state));
  const layer = topo.objects[Object.keys(topo.objects)[0]];
  const boundaryCounts = countByState(layer.geometries.map((geometry) =>
    String(geometry.properties?.pc_name).toUpperCase() === "LADAKH"
      ? "Ladakh"
      : geometry.properties?.st_name,
  ));
  assert.equal(snapshot.records.length + vacant.length, 543);
  assert.equal(layer.geometries.length, 543);
  assert.deepEqual([...seatCounts].sort(), [...boundaryCounts].sort());
  assert.equal(seatCounts.get("Maharashtra"), 48);
  assert.equal(seatCounts.get("Bihar"), 40);
  assert.equal(seatCounts.get("Himachal Pradesh"), 4);
});

test("runtime state canonicalization covers the aliases present in the ADR Rajya Sabha source", async () => {
  const source = await readFile(new URL("../lib/geo-names.ts", import.meta.url), "utf8");
  const geoNames = await import(`data:text/javascript;base64,${Buffer.from(stripTypeScriptTypes(source)).toString("base64")}`);
  assert.equal(geoNames.toMapStateName("Chattisgarh"), "Chhattisgarh");
  assert.equal(geoNames.toMapStateName("Jammu And Kashmir"), "Jammu and Kashmir");
  assert.equal(geoNames.toMapStateName("NCT Of Delhi"), "Delhi");
  assert.equal(geoNames.toAdrStateName("Chattisgarh"), "Chhattisgarh");
  assert.equal(geoNames.toAdrStateName("Jammu And Kashmir"), "Jammu Kashmir");
  assert.equal(geoNames.toAdrStateName("NCT Of Delhi"), "Delhi");
});
