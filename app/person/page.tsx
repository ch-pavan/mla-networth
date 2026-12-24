"use client";

import Link from "next/link";
import { SiteHeader } from "../components/SiteChrome";
import { useEffect, useState } from "react";
import { availableMoney, declaredNetWorth, formatRupees as money, type MoneyStatus } from "../../lib/format-money";
import { fetchJson } from "../../lib/fetch-json";
import { memberLinksUrl, type MemberLinks } from "../../lib/profile-url";
import { publicUrl } from "../../lib/public-url";

type Candidate = {
  candidateId:number; name:string; normalizedName:string; constituency:string; party:string;
  criminalCases:number; education:string; assets:number|null; assetsStatus?:MoneyStatus;
  liabilities:number|null; liabilitiesStatus?:MoneyStatus; electionYear?:number;
  electionDate?:string|null; electionType?:string; baseConstituency?:string; candidateUrl:string;
};
type Election = { state:string; electionYear:number; electionFolder:string; file:string };
type CandidateIndex = { states:{state:string;elections:Election[]}[] };
type CandidateShard = { meta:Election; records:Candidate[] };
type Profile = {
  name:string;state:string;year:number;constituency:string;party:string;
  assets:number|null;liabilities:number|null;criminalCases:number|null;education:string;sourceUrl:string;
  electionDate?:string|null;electionType?:string;recordId:string;
};
const initials=(name:string)=>name.split(/\s+/).filter(x=>x.length>1).slice(0,2).map(x=>x[0]).join("");
const memberTitle=(path:string)=>path.startsWith("/mla/")?"MLA":path.startsWith("/lok-sabha/")?"Lok Sabha MP":"Rajya Sabha MP";

export default function PersonPage(){
  const [profile,setProfile]=useState<Profile|null>(null);
  const [memberPath,setMemberPath]=useState<string|null>(null);
  const [error,setError]=useState("");

  useEffect(()=>{
    const controller=new AbortController();
    const load=async()=>{
      const params=new URLSearchParams(window.location.search);
      const type=params.get("type");
      if(type==="candidate"){
        const folder=params.get("election")??"";
        const id=Number(params.get("id"));
        const index=await fetchJson<CandidateIndex>(publicUrl("/data/candidates/index.json"),controller.signal);
        const election=index.states.flatMap(s=>s.elections).find(e=>e.electionFolder.toLowerCase()===folder.toLowerCase());
        if(!election)throw new Error("Election record not found");
        const shard=await fetchJson<CandidateShard>(publicUrl(election.file),controller.signal);
        const person=shard.records.find(r=>r.candidateId===id);
        if(!person)throw new Error("Candidate record not found");
        const recordYear=person.electionYear??election.electionYear;
        const assets=availableMoney(person.assets,person.assetsStatus);
        const liabilities=availableMoney(person.liabilities,person.liabilitiesStatus);
        setProfile({name:person.name,state:election.state,year:recordYear,constituency:person.baseConstituency||person.constituency,party:person.party,assets,liabilities,criminalCases:person.criminalCases,education:person.education,sourceUrl:person.candidateUrl,electionDate:person.electionDate,electionType:person.electionType,recordId:`${election.electionFolder}/${person.candidateId}`});
        const links=await fetchJson<MemberLinks>(publicUrl(memberLinksUrl(election.electionFolder)),controller.signal).catch(()=>null);
        if(!controller.signal.aborted)setMemberPath(links?.[id]?.path??null);
        return;
      }

      throw new Error("This link has moved. Search for the name to open the current record.");
    };
    void load().catch(error=>{if(!controller.signal.aborted)setError(error instanceof Error?error.message:"Record unavailable")});
    return ()=>controller.abort();
  },[]);

  const netWorth=profile?declaredNetWorth(profile.assets,profile.liabilities):null;

  return <><a className="skipLink" href="#main-content">Skip to public record</a><main className="personPage" id="main-content">
    <SiteHeader/>
    {!profile&&!error&&<section className="personLoading"><i></i><p>Opening the public record…</p></section>}
    {error&&<section className="personLoading"><h1>Record unavailable</h1><p>{error}</p><Link href="/">Return to NetaWorth</Link></section>}
    {profile&&<>
      <section className="personHero">
        <div className="personCrumb">PUBLIC RECORD / {profile.state.toUpperCase()} / {profile.year}</div>
        <div className="personHeroGrid"><div className="personMonogram">{initials(profile.name)}</div><div><span className="recordType">CANDIDATE AFFIDAVIT</span><h1>{profile.name}</h1><p><b>{profile.party}</b> · {profile.constituency}, {profile.state}</p></div><div className="personNet"><small>ASSETS LESS LIABILITIES</small><b>{money(netWorth)}</b><span>{netWorth===null?"Requires both declared values":"Based on declared values"}</span></div></div>
      </section>
      <section className="personContent">
        <div className="personMain">
          <div className="personMetrics"><article><small>DECLARED ASSETS</small><b>{money(profile.assets)}</b></article><article><small>LIABILITIES</small><b>{money(profile.liabilities)}</b></article><article><small>CRIMINAL CASES</small><b>{profile.criminalCases??"Unavailable"}</b></article></div>
          {memberPath&&<p className="memberLink">{profile.name} is a sitting {memberTitle(memberPath)}. <Link href={memberPath}>Open the full record with past affidavits</Link></p>}
          <p className="singleRecord">Only the selected candidate affidavit is shown; same-name records are not combined.</p>
        </div>
        <aside className="personFacts"><span>RECORD DETAILS</span><dl><div><dt>Election year</dt><dd>{profile.year}</dd></div>{profile.electionDate&&<div><dt>Election date</dt><dd><time dateTime={profile.electionDate}>{profile.electionDate}</time></dd></div>}{profile.electionType&&<div><dt>Election type</dt><dd>{profile.electionType}</dd></div>}<div><dt>State / UT</dt><dd>{profile.state}</dd></div><div><dt>Constituency</dt><dd>{profile.constituency}</dd></div><div><dt>Party</dt><dd>{profile.party}</dd></div><div><dt>Education</dt><dd>{profile.education||"Not declared"}</dd></div><div><dt>NetaWorth record</dt><dd>{profile.recordId}</dd></div></dl><a href={profile.sourceUrl} target="_blank" rel="noreferrer">Verify source affidavit ↗</a><p>These are self-declared figures, not independently audited market wealth. This profile shows only the selected affidavit; same-name records from other elections are not treated as the same person.</p></aside>
      </section>
    </>}
  </main></>;
}
