import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { matchesSearch, namedPerson, searchEntry, searchPeople } from "../lib/search.ts";

const files = [["adr-sitting-mlas", "MLA"], ["lok-sabha-sitting-mps", "LS"], ["rajya-sabha-sitting-mps", "RS"]];
const people = (await Promise.all(files.map(async ([file, house]) => {
  const { records } = JSON.parse(await readFile(new URL(`../public/data/${file}.json`, import.meta.url), "utf8"));
  return records.filter((row) => row.assets !== null).map((row) => ({
    ...row, house, search: searchEntry({ name: row.name, party: row.party, constituency: row.constituency ?? "", state: row.state, house }),
  }));
}))).flat();
const parties = (query) => new Set(searchPeople(people, query).map((person) => person.party));

test("search finds parties by the short names people use", () => {
  assert.ok(parties("TVK").has("Tamilaga Vettri Kazhagam"));
  assert.ok(parties("TMC").has("MAITC"));
  assert.ok(parties("NCPI").has("Nationalist Citizens Party of India"));
  assert.ok(parties("congress").has("INC"));
  assert.ok(parties("AIMIM").size > 0);
  assert.ok(parties("jdu").has("JD(U)"));
  assert.deepEqual([...parties("samajwadi party")], ["SP"]);
});

test("search opens a person only when the name is clear", () => {
  assert.match(namedPerson(people, "D K Shivakumar").name, /Shivakumar/);
  assert.match(namedPerson(people, "DK Shivakumar").name, /Shivakumar/);
  assert.match(namedPerson(people, "Jaya Bachchan").name, /Jaya Amitabh Bachchan/);
  assert.match(namedPerson(people, "y s jagan").name, /Jagan Mohan Reddy/i);
  assert.equal(namedPerson(people, "Narendra Modi").constituency, "VARANASI");
  for (const shared of ["sharma", "modi", "yogi", "BJP", "Tamil Nadu", ""]) assert.equal(namedPerson(people, shared), null, shared);
});

test("search puts whole-word name matches first", () => {
  assert.deepEqual(searchPeople(people, "modi").slice(0, 3).every((person) => /\bmodi\b/i.test(person.name)), true);
  assert.equal(matchesSearch("Kanakapura", "kanaka"), true);
  assert.equal(matchesSearch("Kanakapura", "pu"), false);
  assert.equal(matchesSearch("Kanakapura", ""), true);
});
