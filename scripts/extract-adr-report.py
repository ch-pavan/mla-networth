#!/usr/bin/env python3
"""Extract ADR's all-India sitting MLA appendix into a reviewable JSON snapshot."""
import argparse, hashlib, json, os, re
from concurrent.futures import ProcessPoolExecutor
from datetime import datetime, timezone
from pathlib import Path
import pdfplumber

SOURCE_URL=(
    "https://adrindia.org/sites/default/files/"
    "Analysis_of_Sitting_MLAs_from_28_State_Assemblies_and_3_Union_Territories_of_India_2026_English.pdf"
)
# Totals printed in the report's own summary. The extract must reproduce them.
EXPECTED={"records":4084,"withCases":1868,"withSeriousCases":1264,"women":401}
FIRST_PAGE=72
PARTY_ALIASES={"NCP- Sharadchandra Pawar":"NCP-Sharadchandra Pawar"}
# The archives and boundary files key this state without "and".
STATE_ALIASES={"Jammu and Kashmir":"Jammu Kashmir"}
BYE_ELECTION=re.compile(r"\s*:?\s*\(?\s*bye[\s-]*election\s*(?:on)?\s*(\d{1,2})-(\d{1,2})-\s*(\d{4})\)?\s*$",re.I)

def money(value):
    if not value: return 0
    # Narrow columns can wrap "Rs." and the digits; the rounded "43 Crore+" line is never part of the amount.
    amount=" ".join(line for line in value.split("\n") if not re.search(r"\+\s*$",line))
    digits=re.sub(r"[^0-9]","",amount)
    return int(digits) if digits else 0

def clean(value):
    text=(value or "").replace("\n"," ")
    try: text=text.encode("cp1252").decode("utf-8")
    except (UnicodeEncodeError,UnicodeDecodeError): pass
    return re.sub(r"\s+"," ",text).strip()

def assembly(value):
    match=re.search(r"\b(20\d{2})$",clean(value))
    if not match: return clean(value),None
    state=re.sub(r"\s+Assembly$","",clean(value)[:match.start()].strip())
    return STATE_ALIASES.get(state,state),int(match.group(1))

def seat(value,year):
    text=clean(value)
    match=BYE_ELECTION.search(text)
    if not match: return text,year,None
    day,month,bye_year=(int(part) for part in match.groups())
    return text[:match.start()].strip(),bye_year,f"{bye_year:04d}-{month:02d}-{day:02d}"

def count(value):
    text=(value or "").strip()
    return int(text) if text.isdigit() else 0

def read_pages(task):
    path,first,last=task
    rows=[]
    with pdfplumber.open(path) as doc:
        for page in doc.pages[first:last]:
            for table in page.extract_tables():
                for row in table:
                    if not row or len(row)<13 or not (row[0] or "").strip().isdigit(): continue
                    state,assembly_year=assembly(row[1])
                    if not state or not assembly_year: continue
                    constituency,year,bye_date=seat(row[2],assembly_year)
                    party=clean(row[4])
                    record={
                        "rank":int(row[0]), "state":state, "electionYear":year,
                        "constituency":constituency, "name":clean(row[3]), "party":PARTY_ALIASES.get(party,party),
                        "age":int(row[5]) if (row[5] or "").strip().isdigit() else None,
                        "gender":clean(row[6]), "assets":money(row[7]), "liabilities":money(row[8]),
                        "criminalCases":count(row[9]), "seriousCriminalCases":count(row[10]),
                        "education":clean(row[11]), "panDeclared":clean(row[12])=="Y",
                    }
                    if bye_date: record.update(electionType="by-election",electionDate=bye_date)
                    rows.append(record)
    return rows

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("pdf")
    parser.add_argument("output")
    args=parser.parse_args()
    pdf_path=Path(args.pdf)
    with pdfplumber.open(pdf_path) as doc: page_count=len(doc.pages)
    step=12
    tasks=[(str(pdf_path),first,min(first+step,page_count)) for first in range(FIRST_PAGE-1,page_count,step)]
    with ProcessPoolExecutor(max_workers=max(1,min(8,(os.cpu_count() or 2)-2))) as pool:
        rows=[row for chunk in pool.map(read_pages,tasks) for row in chunk]
    rows.sort(key=lambda r:r["rank"])
    if [row["rank"] for row in rows]!=list(range(1,len(rows)+1)):
        seen={row["rank"] for row in rows}
        raise SystemExit(f"Ranks are not contiguous: {len(rows)} rows, missing {sorted(set(range(1,EXPECTED['records']+1))-seen)[:20]}")
    found={
        "records":len(rows),
        "withCases":sum(row["criminalCases"]>0 for row in rows),
        "withSeriousCases":sum(row["seriousCriminalCases"]>0 for row in rows),
        "women":sum(row["gender"]=="F" for row in rows),
    }
    print(json.dumps({"expected":EXPECTED,"found":found}))
    if found["records"]!=EXPECTED["records"]: raise SystemExit("Record count differs from the report summary")
    payload={
        "meta":{
            "title":"Analysis of Sitting MLAs from 28 State Assemblies and 3 Union Territories of India 2026",
            "publisher":"Association for Democratic Reforms",
            "asOf":"2026-11",
            "published":"2026-12-18",
            "sourceUrl":SOURCE_URL,
            "primarySource":"Election Commission of India candidate affidavits",
            "sourceSha256":hashlib.sha256(pdf_path.read_bytes()).hexdigest(),
            "extractedAt":datetime.now(timezone.utc).isoformat(),
            "recordCount":len(rows),
            "totalSeats":4123,
            "vacantSeats":20,
            "affidavitsUnavailable":19,
            "note":"Self-declared affidavit values. Not independently audited market wealth. ADR analysed 4,084 of 4,123 seats as of November 2026; 20 seats were vacant and 19 affidavits were unavailable."
        },
        "records":rows
    }
    Path(args.output).parent.mkdir(parents=True,exist_ok=True)
    Path(args.output).write_text(json.dumps(payload,separators=(",",":"),ensure_ascii=False)+"\n",encoding="utf-8")

if __name__=="__main__": main()
