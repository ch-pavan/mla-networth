import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { ageGap, keepMynetaLink, memberKey, nameOverlap, parsePersonComparison, parsePersonPage, partyKey, sameFamilyName, sameName, samePerson, sameSeatName } from "../scripts/lib/person-links.mjs";

const json = async (path) => JSON.parse(await readFile(new URL(path, import.meta.url), "utf8"));

test("reads age, family name and MyNeta's person link from an affidavit page", () => {
  const page = `<b>S/o|D/o|W/o:</b> Late Kharjura Naidu<br><b>Age:</b> 74 <a href='/compare_profile.php?group_id=ePH7YVorTmeLB3c9EmDT'>more</a>`;
  assert.deepEqual(parsePersonPage(page), { age: 74, relative: "Late Kharjura Naidu", group: "ePH7YVorTmeLB3c9EmDT" });
  assert.equal(parsePersonPage("<b>S/o|D/o|W/o:</b> Ethirajilu <b>Age:</b> 76").group, null);
});

test("reads every election on a MyNeta comparison page, but not ministers' yearly declarations", () => {
  const row = (href, title, seat, age, party, money) => `<tr><td><a href='/${href}'>${title}</a></td><td>${seat}</td><td>${age}</td><td>${party}</td><td>No</td><td>0</td><td>Graduate</td><td>${money}<br> ~ 1 Crore+</td><td>0</td><td>Y</td></tr>`;
  const rows = parsePersonComparison(`<table>${[
    row("AndhraPradesh2024/candidate.php?candidate_id=178", "Ys Jagan Mohan Reddy in Andhra Pradesh 2024", "PULIVENDLA", 51, "YSRCP", "7,57,65,03,781"),
    row("lsbyelection/candidate.php?candidate_id=53", "Y.S. Jagan Mohan Reddy in Loksabha Bye Election", "KADAPA :BYE- ELECTION ON 08-05-2011", 38, "YSRCP", "4,45,70,47,264"),
    row("bihar2014bye/candidate.php?candidate_id=17", "A B in Bihar Bye Election 2013", "MAHARAJGANJ : BYE-ELECTION ON 7-05-2014", 48, "IND", "2,05,19,907"),
    row("rajsab09aff/candidate.php?candidate_id=250", "A B in Rajya Sabha Affidavits", "ANDHRA PRADESH (2010-2016) -A B", 49, "TDP", "1,89,69,51,720"),
    row("Biharministers2014/candidate.php?candidate_id=22", "A B in Bihar Ministers 2014", "PARBATTA", 46, "RJD", "69,39,425"),
  ].join("")}</table>`);
  assert.deepEqual(rows.map(({ year, assets, age }) => [year, assets, age]), [
    [2024, 7576503781, 51], [2011, 4457047264, 38], [2014, 20519907, 48], [2010, 1896951720, 49],
  ]);
  assert.equal(rows[1].url, "https://www.myneta.info/lsbyelection/candidate.php?candidate_id=53");
});

test("matches spelling variants but not different names", () => {
  for (const [left, right] of [["Velu. E.V", "E V Velu"], ["Nasser S. M", "S.M.Nasar"], ["Ethirajilu", "Ethrajulu"], ["Ravi Kumar", "Ravikumar"], ["Late Gangaram Jana", "Gangaram Jana"]]) {
    assert.equal(nameOverlap(left, right), 1, `${left} / ${right}`);
  }
  for (const [left, right] of [["Roop Singh Nagar", "Rajvir"], ["Ramesh Kumar", "Suresh Kumar"]]) assert.ok(nameOverlap(left, right) < 1, `${left} / ${right}`);
});

test("needs the name, age and family name to agree before joining two affidavits", () => {
  const nagar = { name: "Rajesh Nagar", year: 2024, age: 55, relative: "Sh Roop Singh Nagar", seat: "TIGAON" };
  assert.equal(ageGap(nagar, { year: 2014, age: 41 }), 4);
  assert.equal(samePerson(nagar, { name: "Rajesh Nagar", year: 2014, age: 41, relative: "SHRI RAJVIR", seat: "TIGAON" }), false);
  assert.equal(samePerson(nagar, { name: "Rajesh Nagar", year: 2014, age: 45, relative: "Roop Singh Nagar", seat: "TIGAON" }), true);
  const son = { name: "Krishna Chaitanya Reddy Putha", year: 2024, age: 35, relative: "Putha Narasimha Reddy", seat: "KAMALAPURAM" };
  assert.equal(samePerson(son, { name: "Putha Narasimha Reddy", year: 2019, age: 60, relative: "Putha Chinna Reddy", seat: "KAMALAPURAM" }), false);
});

test("never joins a parent and child who share a surname, seat and party", () => {
  assert.equal(sameName("R.S. Bali", "G.s. Bali"), false);
  assert.equal(sameName("Nasser S. M", "S.M.Nasar"), true);
  assert.equal(sameName("Selvaraj V", "Selvaraj M"), false);
  const pairs = [
    [{ name: "Vijayendra Yediyurappa", year: 2023, age: 47, relative: "B.S. Yediyurappa" }, { name: "B S Yadiyurappa", year: 2018, age: 75, relative: "SIDDALINGAPPA" }],
    [{ name: "Deepti Kiran Maheshwari", year: 2023, age: 36, relative: "Dr. Satyanarayan Maheshwari" }, { name: "Kiran Maheshwari", year: 2018, age: 57, relative: "Dr. Satyanarayan Maheshwari" }],
    [{ name: "Subhash Singh", year: 2025, age: 49, relative: "Binod Kumar Singh" }, { name: "Subash Singh", year: 2020, age: 57, relative: "Baban Singh" }],
  ];
  const ariyalur = { name: "Rajendran S", year: 2026, age: 66, relative: "K. Subbarayan", seat: "ARIYALUR", party: "AIADMK" };
  assert.equal(samePerson(ariyalur, { name: "S. Rajendran", year: 2014, age: 57, relative: "Subburayan", seat: "VILUPPURAM", party: "AIADMK", won: true }), false);
  assert.equal(sameName("O. P. Srivastava", "Vinai Prakash Srivastava"), false);
  const munger = { name: "Kumar Pranay", year: 2025, age: 52, relative: "Bhola Prasad Choudhary", seat: "MUNGER", party: "BJP" };
  assert.equal(samePerson(munger, { name: "Pranav Kumar", year: 2020, age: 47, relative: "Niranjan Prasad Singh", seat: "MUNGER", party: "BJP", won: true }), false);
  const salumber = { name: "Shanta Amrit Lal Meena", year: 2024, age: 60, relative: null, seat: "SALUMBER (ST)", party: "BJP", female: true };
  assert.equal(samePerson(salumber, { name: "Amrit Lal", year: 2013, age: 51, relative: "Goma", seat: "SALUMBER", party: "BJP", won: true }), false);
  // Two different MLAs from Chamkaur Sahib: the second is Charanjit Singh Channi.
  const chamkaur = { name: "Charanjit Singh", year: 2022, age: 61, relative: "Sardara Singh", seat: "CHAMKAUR SAHIB (SC)", party: "AAP" };
  assert.equal(samePerson(chamkaur, { name: "Charanjit Singh", year: 2012, age: 48, relative: "Harsa Singh", seat: "CHAMKAUR SAHIB (SC)", party: "IND", won: true }), false);
  for (const [child, parent] of pairs) assert.equal(samePerson({ ...child, seat: "X", party: "BJP" }, { ...parent, seat: "X", party: "BJP", won: true }), false, child.name);
});

test("accepts a father's name spelt differently, and a mistyped age for a returning winner", () => {
  for (const [left, right] of [["K.S. Arthanarikoondar", "K.S.Arthanarigounder"], ["Ganga Charan Rajput", "Gangacharan"], ["B. Krishnasamy", "B KRISHNASAMIKOUNDAL"], ["Late Alauddin Laskar", "LATE - HAZI ALA UDDIN LASKAR"]]) assert.equal(sameFamilyName(left, right), true, `${left} / ${right}`);
  for (const [left, right] of [["Ethirajilu", "Kannu"], ["Gunasingh", "GANAPATHY G"], ["Ujagar Singh", "Dhian Singh"], ["Lt. Prabhat Roy", "Late Gopal Roy"]]) assert.equal(sameFamilyName(left, right), false, `${left} / ${right}`);
  const anita = { name: "Anita Bhadel", year: 2023, age: 43, relative: "Gurmeet Singh", seat: "AJMER SOUTH (SC)", party: "BJP", female: true };
  const older = { name: "Anita Bhadel", year: 2018, age: 47, relative: "Bheem Singh", seat: "AJMER SOUTH (SC)", party: "BJP" };
  assert.equal(samePerson(anita, { ...older, won: true }), true);
  assert.equal(samePerson(anita, { ...older, won: false }), false);
});

test("drops a stranger from a MyNeta list but keeps a changed spelling", () => {
  const member = { name: "Brij Bhushan Rajput", year: 2022, age: 39, relative: "Ganga Charan Rajput" };
  assert.equal(keepMynetaLink(member, { name: "Brijbhushan", year: 2017, age: 35, relative: "Gangacharan" }), true);
  assert.equal(keepMynetaLink(member, { name: "Annapurna Aleti", year: 2009, age: 53, relative: "Mahipal Reddy" }), false);
  const wife = { name: "Harsimrat Kaur Badal", year: 2024, age: 57, relative: "S. Sukhbir Singh Badal" };
  assert.equal(keepMynetaLink(wife, { name: "Sukhbir Singh Badal", year: 2009, age: 45, relative: "S.Parkash Singh" }), false);
  const patel = { name: "Rushikesh Ganeshbhai Patel", year: 2022, age: 60, relative: "Ganeshbhai Patel" };
  assert.equal(keepMynetaLink(patel, { name: "Patel Rushikeshbhai Ganeshbhai", year: 2012, age: 50, relative: "Patel G" }), true);
  const son = { name: "Rajesh Shriramji Wankhade", year: 2024, age: 54, relative: "Lt. Shriramji Wankhade" };
  assert.equal(keepMynetaLink(son, { name: "Rajesh Shriram Wankhade", year: 2019, age: 49, relative: "Shriram Bhikanrao Wankhade" }), true);
});

test("every sitting member was checked, and no rejected affidavit is on a page", async () => {
  const [links, histories, ...snapshots] = await Promise.all([
    json("../data/person-links.json"), json("../public/data/sitting-mla-asset-histories.json"),
    json("../public/data/adr-sitting-mlas.json"), json("../public/data/lok-sabha-sitting-mps.json"), json("../public/data/rajya-sabha-sitting-mps.json"),
  ]);
  for (const [index, chamber] of ["assembly", "lok_sabha", "rajya_sabha"].entries()) {
    for (const record of snapshots[index].records) {
      const entry = links.members[chamber][memberKey(record)];
      assert.ok(entry, `${record.name}: run npm run data:person-links`);
      const allowed = new Map(entry.linked.map((row) => [row.url, row]));
      for (const point of histories[chamber][String(record.rank)]?.points.slice(0, -1) ?? []) {
        const row = allowed.get(point.sourceUrl);
        assert.ok(row && row.assets === point.assets && row.year === point.year, `${record.name} ${point.year} has no checked affidavit`);
        assert.ok(!entry.notSame.includes(point.sourceUrl), `${record.name} ${point.year} belongs to someone else`);
      }
    }
  }
});

test("matches parties and seats across spellings", () => {
  assert.equal(partyKey("Jammu & Kashmir National Conference"), partyKey("JKNC"));
  assert.equal(partyKey("All India United Democratic Front"), partyKey("AIUDF"));
  assert.notEqual(partyKey("BJP"), partyKey("BJD"));
  assert.equal(sameSeatName("MANKHURD SHIVAJINAGAR", "Mankhurd Shivaji Nagar"), true);
  assert.equal(sameSeatName("SILLI", "RANCHI"), false);
});
