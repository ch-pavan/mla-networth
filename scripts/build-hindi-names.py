"""Hindi spellings for members and seats: Wikidata (CC0) first, then data/hi/own-spellings.json.

Names that rest on our own or an uncertain spelling are listed under "unchecked"; their pages stay out of search engines.
Run: python3 scripts/build-hindi-names.py
"""
import collections
import json
import pathlib
import re
import unicodedata
from urllib import parse, request

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "hi"
STATES = json.loads((OUT / "states.json").read_text())
OWN = json.loads((OUT / "own-spellings.json").read_text())
PREFIXES = "PREFIX wdt: <http://www.wikidata.org/prop/direct/> PREFIX wd: <http://www.wikidata.org/entity/> PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#> "
SEAT = re.compile(r"(.+?),? (?:Assembly|Lok Sabha|Vidhan Sabha|Legislative Assembly) constituency", re.I)


def labels(pattern):
    query = PREFIXES + f'SELECT ?e ?l WHERE {{ {pattern} ?p rdfs:label ?l . FILTER(lang(?l)="hi") ?p rdfs:label ?e . FILTER(lang(?e)="en") }}'
    call = request.Request("https://qlever.dev/api/wikidata?" + parse.urlencode({"query": query}), headers={"Accept": "application/sparql-results+json", "User-Agent": "hindi-label-build/1.0"})
    rows = json.load(request.urlopen(call, timeout=120))["results"]["bindings"]
    pairs = [(row["e"]["value"], re.sub(r"\s*\(.*?\)", "", row["l"]["value"]).strip()) for row in rows]
    return [(en, hi) for en, hi in pairs if re.search("[\u0900-\u097f]", hi) and not re.search("[A-Za-z]", hi)]


def words(name):
    plain = "".join(c for c in unicodedata.normalize("NFKD", name) if not unicodedata.combining(c)).lower()
    return re.findall(r"[a-z]+", re.sub(r"\(.*?\)|\b(?:dr|shri|smt|adv|prof|sri)\b\.?", " ", plain))


def seat_key(seat):
    return re.sub(r"[^a-z]", "", re.sub(r"\(.*?\)", "", seat.lower()))


def bare_seat(label):
    return re.split(r"\s*,?\s*(?:विधान|लोक)[\s\u200c\u200d-]*सभा|\s*[(,]", label)[0].strip()


def best(counter):
    # Ties go to the alphabetically first spelling, so a rerun gives the same file.
    return min(counter.items(), key=lambda item: (-item[1], item[0]))


full, votes = collections.defaultdict(collections.Counter), collections.defaultdict(collections.Counter)
for en, hi in labels("?p wdt:P27 wd:Q668 . ?p wdt:P31 wd:Q5 ."):
    parts, spelled = words(en), hi.split()
    if len(spelled) >= len(parts):  # a shorter label has dropped part of the name
        full[" ".join(parts)][hi] += 1
    if len(parts) == len(spelled):
        for part, spelling in zip(parts, spelled):
            votes[part][spelling] += 1

constituency, place = collections.defaultdict(collections.Counter), collections.defaultdict(collections.Counter)
for en, hi in labels("?p wdt:P17 wd:Q668 ."):
    seat = SEAT.match(en)
    if seat:
        constituency[seat_key(seat[1])][bare_seat(hi)] += 1
    else:
        place[seat_key(en)][re.sub(r"\s*(?:जिला|ज़िला|तहसील|,).*$", "", bare_seat(hi)).strip()] += 1

names, unchecked, seats, missing = {}, [], {}, []
for state in STATES:
    for file in sorted((ROOT / "data" / "profiles").glob(f"*/{state}.json")):
        for person in json.loads(file.read_text())["people"]:
            name, parts = person["name"], words(person["name"])
            known = full.get(" ".join(parts))
            if known:
                names[name] = best(known)[0]
            else:
                spelled = [OWN["words"].get(part) or (best(votes[part])[0] if votes[part] else None) for part in parts]
                if not parts or None in spelled:
                    missing.append(name)
                    continue
                names[name] = " ".join(spelled)
                sure = all(part not in OWN["words"] and best(votes[part])[1] >= 2 and best(votes[part])[1] / sum(votes[part].values()) >= 0.7 for part in parts)
                if not sure:
                    unchecked.append(name)
            seat = person["constituency"]
            if not seat:
                continue
            tag = re.search(r"\((SC|ST)\)", seat)
            bare = re.sub(r"\s*\((?:SC|ST)\)", "", seat)
            found = constituency.get(seat_key(seat))
            hindi = OWN["seats"].get(bare) or (best(found)[0] if found else None) or (best(place[seat_key(seat)])[0] if place.get(seat_key(seat)) else None)
            if hindi:
                seats[seat] = hindi + ({"SC": " (अ.जा.)", "ST": " (अ.ज.जा.)"}[tag[1]] if tag else "")
            else:
                missing.append(seat)

result = {"names": dict(sorted(names.items())), "unchecked": sorted(set(unchecked)), "seats": dict(sorted(seats.items()))}
(OUT / "names.json").write_text(json.dumps(result, ensure_ascii=False, indent=1) + "\n")
print(f"{len(names)} names, {len(result['unchecked'])} of them unchecked, {len(seats)} seats; no Hindi for {sorted(set(missing))}")
