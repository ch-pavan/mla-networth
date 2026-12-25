import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import test from "node:test";
import { toMapStateName } from "../lib/geo-names.ts";
import { HOUSE_SEGMENT, profilePath } from "../lib/profile-url.ts";
import { keepProvenRows } from "../scripts/lib/archive-person-history.mjs";
import { parseRajyaSabhaTermLabel } from "../scripts/lib/myneta-records.mjs";

const root = new URL("../", import.meta.url);
const json = async (path) => JSON.parse(await readFile(new URL(path, root), "utf8"));
const snapshots = [
  ["assembly", "public/data/adr-sitting-mlas.json"],
  ["lok_sabha", "public/data/lok-sabha-sitting-mps.json"],
  ["rajya_sabha", "public/data/rajya-sabha-sitting-mps.json"],
];

test("every MLA and MP has one page whose figures match the snapshot", async () => {
  const index = await json("data/profiles/index.json");
  const pages = new Map();
  for (const { house, slug, count } of index.states) {
    const { state, people } = await json(`data/profiles/${house}/${slug}.json`);
    assert.equal(people.length, count);
    for (const person of people) {
      const path = `/${house}/${slug}/${person.slug}`;
      assert.ok(!pages.has(path), `duplicate page ${path}`);
      pages.set(path, { state, person });
    }
  }
  let records = 0;
  for (const [chamber, file] of snapshots) {
    for (const record of (await json(file)).records) {
      records += 1;
      const page = pages.get(profilePath({ chamber, ...record }));
      assert.ok(page, `${record.name} has no page; run npm run data:profiles`);
      assert.equal(page.state, toMapStateName(record.state));
      for (const [field, value] of [["name", record.name], ["party", record.party], ["assets", record.assets], ["liabilities", record.liabilities], ["cases", record.criminalCases], ["rank", record.rank]]) {
        assert.equal(page.person[field], value, `${record.name}: ${field}`);
      }
      const [year, assets, sourceUrl] = page.person.history.at(-1);
      assert.deepEqual([year, assets], [record.electionYear, record.assets], record.name);
      assert.match(sourceUrl, /^https:\/\//);
    }
  }
  assert.equal(pages.size, records);
  assert.deepEqual(new Set(index.states.map(({ house }) => house)), new Set(Object.values(HOUSE_SEGMENT)));
});

test("site text has no long dashes", async () => {
  for (const folder of ["app/", "lib/"]) {
    for (const file of await readdir(new URL(folder, root), { recursive: true })) {
      if (!/\.tsx?$/.test(file)) continue;
      assert.doesNotMatch(await readFile(new URL(folder + file, root), "utf8"), /—|&mdash;/, file);
    }
  }
});

test("only the home page claims the home address as canonical", async () => {
  const layout = await readFile(new URL("app/layout.tsx", root), "utf8");
  assert.doesNotMatch(layout, /canonical:/);
  assert.doesNotMatch(layout, /next\/headers/);
});

test("reads both ways MyNeta writes a Rajya Sabha term", () => {
  for (const label of ["HP(2022-2028) - DR X", "HP(03-Apr-2022-02-Apr-2028) - DR X", "HP (8-JUL-2022-07-JULY-2028) DR X"]) {
    const term = parseRajyaSabhaTermLabel(label);
    assert.deepEqual([term.stateHint, term.termFrom, term.termTo], ["HP", 2022, 2028], label);
  }
});

test("an older affidavit needs more than a matching name", () => {
  const row = (name, year, state, constituency, party, assets) => ({ name, year, state, constituency, party, assets });
  const years = (rows, record) => keepProvenRows(rows, record).map(({ year }) => year);
  const delhi = { state: "Delhi", constituency: "SHAKUR BASTI", party: "BJP", chamber: "assembly" };
  assert.deepEqual(years([
    row("Karnail Singh", 2017, "Punjab", "AMARGARH", "INC", 80),
    row("Karnail Singh", 2020, "Delhi", "SHAKUR BASTI", "BJP", 90),
    row("Karnail Singh", 2025, "Delhi", "SHAKUR BASTI", "BJP", 100),
  ], delhi), [2020, 2025]);
  const telangana = { state: "Telangana", constituency: "KODANGAL", party: "INC", chamber: "assembly" };
  assert.deepEqual(years([
    row("Anumula Revanth Reddy", 2009, "Andhra Pradesh", "KODANGAL", "TDP", 3),
    row("Anumula Revanth Reddy", 2019, "Telangana", "MALKAJGIRI", "INC", 24),
    row("Anumula Revanth Reddy", 2019, "Andhra Pradesh", "KODANGAL", "INC", 5),
  ], telangana), [2009]);
});

test("profile pages give Google a full date and time", async () => {
  const { sources } = await json("data/profiles/index.json");
  for (const { published } of Object.values(sources)) assert.match(published, /^\d{4}(-\d{2}-\d{2})?$/);
  const page = await readFile(new URL("app/[house]/[state]/[person]/page.tsx", root), "utf8");
  assert.match(page, /dateModified: .*`\$\{source\.published\}T00:00:00\+05:30`/);
});

test("every member in the Hindi states has a Hindi name, seat and party", async () => {
  const { names, seats } = await json("data/hi/names.json");
  const states = await json("data/hi/states.json");
  const parties = await readFile(new URL("lib/hindi.ts", root), "utf8");
  const hindi = /^[^A-Za-z,]*[\u0900-\u097f][^A-Za-z,]*$/;
  for (const { house, slug } of (await json("data/profiles/index.json")).states) {
    if (!(slug in states)) continue;
    for (const { name, constituency, party } of (await json(`data/profiles/${house}/${slug}.json`)).people) {
      assert.match(names[name] ?? "", hindi, `${name} needs a Hindi name; run python3 scripts/build-hindi-names.py`);
      if (constituency) assert.match(seats[constituency] ?? "", hindi, `${constituency} needs a Hindi name`);
      assert.ok(parties.includes(`${JSON.stringify(party)}: `) || parties.includes(`  ${party}: `), `${party} needs a Hindi name`);
    }
  }
});
