"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { availableMoney, compareAvailableMoneyDescending, formatCrores as fmt, type MoneyStatus } from "../../lib/format-money";
import { fetchJson, keptJson } from "../../lib/fetch-json";
import { seatName } from "../../lib/geo-names";
import { selectAssetHistory, normalizePersonName } from "../../lib/profile-history";
import { HOUSE_SEGMENT, memberLinksUrl, profilePath, type House, type MemberLinks } from "../../lib/profile-url";
import { publicUrl } from "../../lib/public-url";
import { HOUSE_BADGE, trailKey, type HomeSnapshot, type Representative } from "../../lib/representatives";
import { matchesSearch, namedPerson, searchEntry, searchPeople } from "../../lib/search";
import { useUrlState, useUrlText } from "../../lib/url-state";
import { buildDisplayableSeatHistories, compareWinnerElections } from "../../lib/winner-history";
import Brand from "./Brand";
import LinkRows from "./LinkRows";
import PageLink from "./PageLink";
import { SiteHeader } from "./SiteChrome";

type AdrRecord = { rank:number; state:string; electionYear?:number|null; constituency:string; name:string; party:string; age:number|null; gender:string|null; assets:number|null; liabilities:number|null; criminalCases:number|null; seriousCriminalCases:number|null; education:string; panDeclared:boolean|null; chamber?:string; electionFolder?:string; candidateId?:number; candidateUrl?:string; term?:string|null };
type AdrSnapshot = { meta:{recordCount:number;sourceUrl:string;published:string;note:string;chamber?:string;title?:string}; records:AdrRecord[] };
type Chamber = "all" | House;

type Sort = "assets"|"growth"|"liabilities";

const FIRST_ROWS = 12;
const FILES = {
  snapshot: publicUrl("/data/adr-sitting-mlas.json"),
  mpSnapshot: publicUrl("/data/lok-sabha-sitting-mps.json"),
  rsSnapshot: publicUrl("/data/rajya-sabha-sitting-mps.json"),
  histories: publicUrl("/data/sitting-mla-asset-histories.json"),
  candidateIndex: publicUrl("/data/candidates/index.json"),
};

type DatasetKey = "snapshot"|"history"|"archive"|"candidateIndex"|"mpSnapshot"|"rsSnapshot";
type DatasetAttempts = Record<DatasetKey,number>;
type HistoryComparison = { state:string;currentYear:number;previousYear:number;name:string;normalizedName:string;party:string;currentAssets:number;previousAssets:number;percentChange:number;remarks:string;comparisonUrl:string;currentSnapshotRank:number|null;matchedToSnapshot:boolean };
type HistorySnapshot = { meta:{electionPagesAvailable:number;comparisonCount:number;snapshotMatchCount:number;firstYear:number;latestYear:number;note:string}; comparisons:HistoryComparison[] };
type SittingHistoryPoint = { year:number;assets:number;sourceUrl:string;state?:string|null;constituency?:string|null;chamber?:string|null };
type SittingHistories = {
  meta:{assemblyRecords:number;multiYearRecords?:number;lokSabhaRecords?:number;rajyaSabhaRecords?:number};
  assembly:Record<string,{points:SittingHistoryPoint[]}>;
  lok_sabha?:Record<string,{points:SittingHistoryPoint[]}>;
  rajya_sabha?:Record<string,{points:SittingHistoryPoint[]}>;
};
type WinnerRecord = { state:string;electionYear:number;electionDate?:string;electionType?:string;baseConstituency?:string;electionFolder:string;rankByAssets:number;candidateId:number;name:string;normalizedName:string;constituency:string;normalizedConstituency:string;party:string;criminalCases:number;education:string;assets:number|null;assetsStatus?:MoneyStatus;liabilities:number|null;liabilitiesStatus?:MoneyStatus;candidateUrl:string };
type WinnerArchive = { meta:{winnerRecords:number;electionFolders:number;states:number;firstYear:number;latestYear:number;note:string}; records:WinnerRecord[] };
type CandidateRecord = { ordinal:number;candidateId:number;name:string;normalizedName:string;constituency:string;normalizedConstituency:string;party:string;criminalCases:number;education:string;assets:number|null;assetsStatus?:MoneyStatus;liabilities:number|null;liabilitiesStatus?:MoneyStatus;electionYear?:number;electionDate?:string|null;electionType?:string;baseConstituency?:string;candidateUrl:string };
type CandidateElection = { state:string;electionYear:number;electionFolder:string;candidateCount:number;constituencyCount:number;complete:boolean;file:string;sourceUrl:string };
type CandidateIndex = { meta:{candidateRecords:number;electionFolders:number;completeElectionFolders:number;states:number;firstYear:number;latestYear:number;note:string};states:{state:string;elections:CandidateElection[]}[] };
type CandidateShard = { meta:CandidateElection;records:CandidateRecord[] };

const HOUSE_PLURAL: Record<House, string> = { assembly: "MLAS", lok_sabha: "LOK SABHA MPS", rajya_sabha: "RAJYA SABHA MPS" };
const parties: Record<string,string> = { BJP:"#f28b22", INC:"#3f78c5", TDP:"#e4c72f", YSRCP:"#2f69b1", BRS:"#e85a98", "Tamilaga Vettri Kazhagam":"#9b2335", DMK:"#c0392b", AIADMK:"#2e8b57", "CPI(M)":"#d94841", AITC:"#38a169", MAITC:"#38a169", SP:"#d94d5c", AAP:"#3677c8", "JD(U)":"#459b71", RJD:"#43985b", IND:"#7d8696" };

const normalizeName = normalizePersonName;
const errorMessage = (error:unknown) => error instanceof Error ? error.message : "The data could not be loaded.";
const formatGender = (gender?:string|null) => {
  if(!gender) return "Not listed";
  const value=gender.trim().toUpperCase();
  if(value==="M"||value==="MALE") return "Male";
  if(value==="F"||value==="FEMALE") return "Female";
  return gender;
};
const formatAgeGender = (age?:number|null, gender?:string|null) => `${age??"Not listed"} / ${formatGender(gender)}`;

function Sparkline({ values, color="#df6b32" }:{values:number[],color?:string}) {
  if(values.length<2) return null;
  const max=Math.max(...values), min=Math.min(...values), range=max-min||1;
  const xAt=(i:number)=>(i/(values.length-1))*90+5;
  const yAt=(v:number)=>34-((v-min)/range)*28;
  const pts=values.map((v,i)=>`${xAt(i)},${yAt(v)}`).join(" ");
  return <svg className="spark" viewBox="0 0 100 40" aria-hidden="true"><polyline points={pts} fill="none" stroke={color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>{values.map((v,i)=><circle key={i} cx={xAt(i)} cy={yAt(v)} r="2.5" fill={color}/>)}</svg>
}

export default function HomeExplorer({ initial, children }:{initial:HomeSnapshot;children:ReactNode}) {
  const router=useRouter();
  const [params,setParams]=useUrlState();
  const [query,setQuery]=useUrlText("q");
  const [suggestOpen,setSuggestOpen]=useState(false);
  const [highlightIndex,setHighlightIndex]=useState(-1);
  const searchWrapRef=useRef<HTMLDivElement|null>(null);
  const chamber:Chamber=(Object.keys(HOUSE_SEGMENT) as House[]).find(house=>HOUSE_SEGMENT[house]===params.get("house"))??"all";
  const wantedState=params.get("state")??"All India";
  const wantedSort=params.get("sort");
  const sort:Sort=wantedSort==="liabilities"||(wantedSort==="growth"&&chamber==="assembly")?wantedSort:"assets";
  const mlaLimit=Math.max(FIRST_ROWS,Number(params.get("show"))||0);
  const setState=(next:string)=>setParams({state:next==="All India"?null:next,show:null});
  const setSort=(next:Sort)=>setParams({sort:next==="assets"?null:next,show:null});
  const [candidateLimit,setCandidateLimit]=useState(50);
  const [seatLimit,setSeatLimit]=useState(8);
  const [snapshot,setSnapshot]=useState(()=>keptJson<AdrSnapshot>(FILES.snapshot));
  const [mpSnapshot,setMpSnapshot]=useState(()=>keptJson<AdrSnapshot>(FILES.mpSnapshot));
  const [rsSnapshot,setRsSnapshot]=useState(()=>keptJson<AdrSnapshot>(FILES.rsSnapshot));
  const [history,setHistory]=useState<HistorySnapshot|null>(null);
  const [sittingHistories,setSittingHistories]=useState(()=>keptJson<SittingHistories>(FILES.histories));
  const [archive,setArchive]=useState<WinnerArchive|null>(null);
  const [lsArchive,setLsArchive]=useState<WinnerArchive|null>(null);
  const [dataErrors,setDataErrors]=useState<Partial<Record<DatasetKey,string>>>({});
  const [dataAttempts,setDataAttempts]=useState<DatasetAttempts>({snapshot:0,history:0,archive:0,candidateIndex:0,mpSnapshot:0,rsSnapshot:0});
  const [requestedSections,setRequestedSections]=useState({history:false,archive:false,candidates:false});
  const archiveState=params.get("seats")??(chamber==="lok_sabha"?"Andhra Pradesh":"Karnataka");
  const [seatQuery,setSeatQuery]=useUrlText("seat",chamber==="assembly"&&!params.has("seats")?"Kanakapura":"");
  const [candidateIndex,setCandidateIndex]=useState(()=>keptJson<CandidateIndex>(FILES.candidateIndex));
  const candidateState=params.get("candidates")??(chamber==="lok_sabha"?"Lok Sabha":"Karnataka");
  const candidateElections=useMemo(()=>candidateIndex?.states.find(s=>s.state===candidateState)?.elections??[],[candidateIndex,candidateState]);
  const candidateYear=Number(params.get("year"))||(candidateElections[0]?.electionYear??2023);
  const [candidateShard,setCandidateShard]=useState<CandidateShard|null>(null);
  const [memberLinks,setMemberLinks]=useState<{folder:string;links:MemberLinks}|null>(null);
  const [candidateQuery,setCandidateQuery]=useUrlText("find");
  const [candidateLoadError,setCandidateLoadError]=useState("");
  const [candidateAttempt,setCandidateAttempt]=useState(0);
  const candidateRequest=useRef(0);
  const pendingSearch=useRef("");
  const explorerSection=useRef<HTMLElement|null>(null);
  const analysisSection=useRef<HTMLElement|null>(null);
  const candidateSection=useRef<HTMLElement|null>(null);
  const archiveSection=useRef<HTMLElement|null>(null);

  useEffect(()=>{
    if(typeof IntersectionObserver==="undefined"){
      const fallback=window.setTimeout(()=>setRequestedSections({history:true,archive:true,candidates:true}),0);
      return ()=>window.clearTimeout(fallback);
    }
    const sectionByElement=new Map<Element,"history"|"archive"|"candidates">();
    if(explorerSection.current) sectionByElement.set(explorerSection.current,"history");
    if(analysisSection.current) sectionByElement.set(analysisSection.current,"history");
    if(candidateSection.current) sectionByElement.set(candidateSection.current,"candidates");
    if(archiveSection.current) sectionByElement.set(archiveSection.current,"archive");
    const observer=new IntersectionObserver(entries=>{
      for(const entry of entries){
        if(!entry.isIntersecting) continue;
        const section=sectionByElement.get(entry.target);
        if(section) setRequestedSections(current=>current[section]?current:{...current,[section]:true});
        observer.unobserve(entry.target);
      }
    },{rootMargin:"200px 0px"});
    sectionByElement.forEach((_,element)=>observer.observe(element));
    return ()=>observer.disconnect();
  },[chamber]); // the archive section exists only for some houses

  useEffect(()=>{
    const controller=new AbortController();
    void fetchJson<AdrSnapshot>(FILES.snapshot,controller.signal,true).then(data=>{
      if(!controller.signal.aborted){setSnapshot(data);setDataErrors(current=>({...current,snapshot:undefined}))}
    }).catch(error=>{if(!controller.signal.aborted)setDataErrors(current=>({...current,snapshot:errorMessage(error)}))});
    return ()=>controller.abort();
  },[dataAttempts.snapshot]);

  useEffect(()=>{
    const controller=new AbortController();
    void fetchJson<AdrSnapshot>(FILES.mpSnapshot,controller.signal,true).then(data=>{
      if(!controller.signal.aborted){setMpSnapshot(data);setDataErrors(current=>({...current,mpSnapshot:undefined}))}
    }).catch(error=>{if(!controller.signal.aborted)setDataErrors(current=>({...current,mpSnapshot:errorMessage(error)}))});
    return ()=>controller.abort();
  },[dataAttempts.mpSnapshot]);

  useEffect(()=>{
    const controller=new AbortController();
    void fetchJson<AdrSnapshot>(FILES.rsSnapshot,controller.signal,true).then(data=>{
      if(!controller.signal.aborted){setRsSnapshot(data);setDataErrors(current=>({...current,rsSnapshot:undefined}))}
    }).catch(error=>{if(!controller.signal.aborted)setDataErrors(current=>({...current,rsSnapshot:errorMessage(error)}))});
    return ()=>controller.abort();
  },[dataAttempts.rsSnapshot]);

  useEffect(()=>{
    const controller=new AbortController();
    void fetchJson<CandidateIndex>(FILES.candidateIndex,controller.signal,true).then(data=>{
      if(!controller.signal.aborted){setCandidateIndex(data);setDataErrors(current=>({...current,candidateIndex:undefined}))}
    }).catch(error=>{if(!controller.signal.aborted)setDataErrors(current=>({...current,candidateIndex:errorMessage(error)}))});
    return ()=>controller.abort();
  },[dataAttempts.candidateIndex]);

  const needsHistories=requestedSections.history||chamber!=="all";
  useEffect(()=>{
    if(!needsHistories) return;
    const controller=new AbortController();
    void fetchJson<SittingHistories>(FILES.histories,controller.signal,true).then(data=>{
      if(!controller.signal.aborted) setSittingHistories(data);
    }).catch(()=>{/* optional enrichment; recontest history remains available */});
    return ()=>controller.abort();
  },[needsHistories]);

  useEffect(()=>{
    if(!requestedSections.history) return;
    if(chamber!=="assembly") return;
    const controller=new AbortController();
    void fetchJson<HistorySnapshot>(publicUrl("/data/adr-recontest-history.json"),controller.signal).then(data=>{
      if(!controller.signal.aborted){setHistory(data);setDataErrors(current=>({...current,history:undefined}))}
    }).catch(error=>{if(!controller.signal.aborted)setDataErrors(current=>({...current,history:errorMessage(error)}))});
    return ()=>controller.abort();
  },[requestedSections.history,dataAttempts.history,chamber]);

  useEffect(()=>{
    if(!requestedSections.archive) return;
    if(chamber==="rajya_sabha"||chamber==="all") return;
    const controller=new AbortController();
    const url=chamber==="lok_sabha"?"/data/lok-sabha-winner-archive.json":"/data/adr-winner-archive.json";
    void fetchJson<WinnerArchive>(publicUrl(url),controller.signal).then(data=>{
      if(!controller.signal.aborted){
        if(chamber==="lok_sabha") setLsArchive(data);
        else setArchive(data);
        setDataErrors(current=>({...current,archive:undefined}));
      }
    }).catch(error=>{if(!controller.signal.aborted)setDataErrors(current=>({...current,archive:errorMessage(error)}))});
    return ()=>controller.abort();
  },[requestedSections.archive,dataAttempts.archive,chamber]);

  useEffect(()=>{
    const focusSearch=(event:KeyboardEvent)=>{
      if((event.metaKey||event.ctrlKey)&&event.key.toLowerCase()==="k"){
        event.preventDefault();
        document.getElementById("search")?.focus();
      }
    };
    window.addEventListener("keydown",focusSearch);
    if(window.location.hash==="#search"){
      document.getElementById("search")?.focus();
      window.history.replaceState(null,"",window.location.pathname+window.location.search);
    }
    return ()=>window.removeEventListener("keydown",focusSearch);
  },[]);

  useEffect(()=>{
    const closeOnOutsideClick=(event:MouseEvent)=>{
      if(searchWrapRef.current&&!searchWrapRef.current.contains(event.target as Node)) setSuggestOpen(false);
    };
    document.addEventListener("mousedown",closeOnOutsideClick);
    return ()=>document.removeEventListener("mousedown",closeOnOutsideClick);
  },[]);

  useEffect(()=>{
    if(!requestedSections.candidates) return;
    const election=candidateElections.find(e=>e.electionYear===candidateYear);
    if(!election) return;
    const requestId=++candidateRequest.current;
    const controller=new AbortController();
    void fetchJson<CandidateShard>(publicUrl(election.file),controller.signal).then(data=>{
      if(!controller.signal.aborted&&requestId===candidateRequest.current){
        setCandidateShard(data);
        setCandidateLoadError("");
      }
    }).catch(error=>{
      if(!controller.signal.aborted&&requestId===candidateRequest.current) setCandidateLoadError(errorMessage(error));
    });
    void fetchJson<MemberLinks>(publicUrl(memberLinksUrl(election.electionFolder)),controller.signal).then(links=>{
      if(!controller.signal.aborted) setMemberLinks({folder:election.electionFolder,links});
    }).catch(()=>{/* every row still opens its affidavit page */});
    return ()=>controller.abort();
  },[candidateElections,candidateYear,candidateAttempt,requestedSections.candidates]);

  const activeSnapshot=chamber==="lok_sabha"?mpSnapshot:chamber==="rajya_sabha"?rsSnapshot:chamber==="all"?null:snapshot;
  const activeArchive=chamber==="lok_sabha"?lsArchive:archive;
  const chamberErrorKey:DatasetKey=chamber==="lok_sabha"?"mpSnapshot":chamber==="rajya_sabha"?"rsSnapshot":"snapshot";
  const mapRecords=useCallback((source:AdrSnapshot|null, house:House, withHistory:boolean):Representative[]=>{
    if(!source) return [];
    const comparisons=new Map<string,HistoryComparison[]>();
    if(withHistory){
      for(const h of history?.comparisons??[]){const key=`${h.state}|${h.normalizedName}`;comparisons.set(key,[...(comparisons.get(key)??[]),h])}
    }
    return source.records.flatMap((r):Representative[]=>{
      const assetsRupees=availableMoney(r.assets);
      const liabilitiesRupees=availableMoney(r.liabilities);
      if(assetsRupees===null) return [];
      const electionYear=r.electionYear??0;
      const segments=(comparisons.get(`${r.state}|${normalizeName(r.name)}`)??[]).sort((a,b)=>a.currentYear-b.currentYear);
      const timeline=withHistory
        ?selectAssetHistory(
          {state:r.state,electionYear,name:r.name,assets:assetsRupees,sourceUrl:r.candidateUrl||source.meta.sourceUrl},
          segments,
          sittingHistories?.[house]?.[String(r.rank)]?.points??initial.trails[trailKey(house,r.rank)],
        )
        :[{year:electionYear||new Date().getFullYear(),assets:assetsRupees,sourceUrl:r.candidateUrl||source.meta.sourceUrl}];
      const firstAssets=timeline[0]?.assets??assetsRupees;
      const growth=timeline.length>1&&firstAssets>0?Math.round(((assetsRupees-firstAssets)/firstAssets)*100):0;
      const years=timeline.map(x=>x.year);
      const values=timeline.map(x=>x.assets/1e7);
      const constituency=r.constituency?seatName(r.constituency):"Rajya Sabha";
      return [{name:r.name,state:r.state,constituency,party:r.party,assets:assetsRupees/1e7,liabilities:liabilitiesRupees===null?null:liabilitiesRupees/1e7,growth,years,values,cases:r.criminalCases,historical:timeline.length>1,education:r.education,age:r.age,gender:r.gender??undefined,sourceRank:r.rank,sourceUrl:r.candidateUrl||(timeline.length>1?timeline.at(-2)?.sourceUrl:undefined)||source.meta.sourceUrl,chamber:house,search:searchEntry({name:r.name,party:r.party,constituency,state:r.state,house:HOUSE_BADGE[house]})}];
    });
  },[history,sittingHistories,initial]);
  const allSettled=[snapshot||dataErrors.snapshot,mpSnapshot||dataErrors.mpSnapshot,rsSnapshot||dataErrors.rsSnapshot].every(Boolean);
  const allData=useMemo(()=>{
    if(chamber==="all"&&!allSettled) return [];
    if(chamber==="all") return [...mapRecords(snapshot,"assembly",true),...mapRecords(mpSnapshot,"lok_sabha",true),...mapRecords(rsSnapshot,"rajya_sabha",true)];
    if(chamber==="lok_sabha") return mapRecords(mpSnapshot,"lok_sabha",true);
    if(chamber==="rajya_sabha") return mapRecords(rsSnapshot,"rajya_sabha",true);
    return mapRecords(snapshot,"assembly",true);
  },[snapshot,mpSnapshot,rsSnapshot,allSettled,chamber,mapRecords]);
  const ready=allData.length>0;
  /** Until every house has loaded, "All India" shows the rows that came with the page. */
  const people=ready||chamber!=="all"?allData:initial.rows;
  const states=["All India",...Array.from(new Set(allData.map(m=>m.state))).sort()];
  const state=!ready||states.includes(wantedState)?wantedState:"All India";
  const searchMatches=useMemo(()=>searchPeople(people,query),[people,query]);
  const filtered=useMemo(()=>(query.trim()?searchMatches:people).filter(m=>state==="All India"||m.state===state).sort((a,b)=>sort==="liabilities"?compareAvailableMoneyDescending(a.liabilities,b.liabilities):b[sort]-a[sort]),[people,searchMatches,query,state,sort]);
  const stateStats=useMemo(()=>Array.from(new Set(allData.map(m=>m.state))).map(s=>{const d=allData.filter(m=>m.state===s);const total=d.reduce((a,b)=>a+b.assets,0);return {state:s, total, avg:d.length?total/d.length:0,count:d.length}}).sort((a,b)=>b.total-a.total).slice(0,8),[allData]);
  const headline=chamber==="all"?initial.rows[0]:allData.length?allData.reduce((a,b)=>b.assets>a.assets?b:a):null;
  const knownNetWorthData=useMemo(()=>allData.filter((record):record is Representative&{liabilities:number}=>record.liabilities!==null),[allData]);
  const totalDeclaredNetWorth=useMemo(()=>knownNetWorthData.reduce((sum,m)=>sum+(m.assets-m.liabilities),0),[knownNetWorthData]);
  const fromPage=chamber==="all"&&!ready;
  const recordTotal=fromPage?initial.recordCount:allData.length;
  const knownTotal=fromPage?initial.knownLiabilities:knownNetWorthData.length;
  const netWorthTotal=fromPage?initial.netWorth:totalDeclaredNetWorth;
  const rowId=(m:Representative)=>trailKey(m.chamber,m.sourceRank);
  const active=filtered[0]??people[0]??null;
  const archiveStates=useMemo(()=>[...new Set((activeArchive?.records??[]).map(r=>r.state))].sort(),[activeArchive]);
  const resolvedArchiveState=archiveStates.includes(archiveState)?archiveState:(archiveStates[0]??archiveState);
  const seatGroups=useMemo(()=>{
    const matching=(activeArchive?.records??[]).filter(row=>row.state===resolvedArchiveState&&matchesSearch(`${row.constituency} ${row.normalizedConstituency}`,seatQuery));
    return buildDisplayableSeatHistories(matching).sort((a,b)=>compareWinnerElections(b.at(-1)!,a.at(-1)!)||a[0].constituency.localeCompare(b[0].constituency));
  },[activeArchive,resolvedArchiveState,seatQuery]);
  const medianGrowth=useMemo(()=>{if(chamber!=="assembly") return 0; const values=(history?.comparisons??[]).map(x=>x.percentChange).filter(Number.isFinite).sort((a,b)=>a-b);return values.length?Math.round(values[Math.floor(values.length/2)]):0},[history,chamber]);
  const growthSummary=initial.growth[chamber];
  const partyStats=useMemo(()=>Object.entries(parties).map(([party,color])=>{const records=allData.filter(record=>record.party===party);const total=records.reduce((sum,record)=>sum+record.assets,0);return {party,color,count:records.length,total,avg:records.length?total/records.length:0}}).filter(item=>item.count>0).sort((a,b)=>b.total-a.total),[allData]);
  const largestPartyTotal=Math.max(1,...partyStats.map(item=>item.total));
  const candidateResults=useMemo(()=>[...(candidateShard?.records??[])].filter(row=>matchesSearch(`${row.name} ${row.constituency} ${row.party}`,candidateQuery)).sort((a,b)=>compareAvailableMoneyDescending(availableMoney(a.assets,a.assetsStatus),availableMoney(b.assets,b.assetsStatus))||a.ordinal-b.ordinal||a.candidateId-b.candidateId),[candidateShard,candidateQuery]);
  const retryData=(key:DatasetKey)=>{
    setDataErrors(current=>({...current,[key]:undefined}));
    setDataAttempts(current=>({...current,[key]:current[key]+1}));
  };
  const suggestions=searchMatches.slice(0,6);
  const showMatches=(value:string)=>{
    setState("All India");
    setQuery(value);
    setSuggestOpen(false);
    document.getElementById("explore")?.scrollIntoView({behavior:"smooth"});
  };
  const showState=(next:string)=>{
    setState(next);
    document.getElementById("explore")?.scrollIntoView({behavior:"smooth"});
  };
  /** Opens the person a search names; a party, seat or shared name lists its matches in the table instead. */
  const runSearch=(value:string)=>{
    if(!value.trim()) return;
    if(!ready){pendingSearch.current=value;setQuery(value);return}
    const person=namedPerson(allData,value);
    if(person) router.push(profilePath(person));
    else showMatches(value);
  };
  useEffect(()=>{
    if(!ready||!pendingSearch.current) return;
    const person=namedPerson(allData,pendingSearch.current);
    pendingSearch.current="";
    if(person) router.push(profilePath(person));
    else document.getElementById("explore")?.scrollIntoView({behavior:"smooth"});
  },[ready,allData,router]);
  const chamberLabel=chamber==="lok_sabha"?"sitting Lok Sabha MPs":chamber==="rajya_sabha"?"sitting Rajya Sabha MPs":chamber==="all"?"legislator records":"sitting MLAs";
  const allError=dataErrors.snapshot||dataErrors.mpSnapshot||dataErrors.rsSnapshot;
  const mlaCount=snapshot?.meta.recordCount??4077;
  const lsCount=mpSnapshot?.meta.recordCount??539;
  const rsCount=rsSnapshot?.meta.recordCount??229;
  const assemblyWinnerCount=archive?.meta.winnerRecords??17785;
  const lsWinnerCount=lsArchive?.meta.winnerRecords??2682;
  const comparisonCount=history?.meta.comparisonCount??10243;
  const winnerTicker=chamber==="lok_sabha"
    ?lsWinnerCount.toLocaleString("en-IN")
    :chamber==="all"
      ?(assemblyWinnerCount+lsWinnerCount).toLocaleString("en-IN")
      :assemblyWinnerCount.toLocaleString("en-IN");
  const winnerTickerLabel=chamber==="lok_sabha"?"Lok Sabha winners":chamber==="all"?"historical winners":"historical winners";
  const historyTicker=comparisonCount.toLocaleString("en-IN");
  const historyTickerLabel="asset comparisons";
  const switchChamber=(next:Chamber)=>{
    if(next===chamber) return;
    setSeatQuery(null);
    setParams({house:next==="all"?null:HOUSE_SEGMENT[next],state:null,show:null,candidates:null,year:null,seats:null,seat:null,...(sort==="growth"?{sort:null}:{})});
  };
  return <><a className="skipLink" href="#main-content">Skip to the database</a><main id="main-content">
    <SiteHeader home="#top"/>

    <section id="top" className="hero">
      <div className="chamberSwitch" role="tablist" aria-label="House">
        <button type="button" role="tab" aria-selected={chamber==="all"} className={chamber==="all"?"active":""} onClick={()=>switchChamber("all")}>All India</button>
        <button type="button" role="tab" aria-selected={chamber==="assembly"} className={chamber==="assembly"?"active":""} onClick={()=>switchChamber("assembly")}>Assemblies</button>
        <button type="button" role="tab" aria-selected={chamber==="lok_sabha"} className={chamber==="lok_sabha"?"active":""} onClick={()=>switchChamber("lok_sabha")}>Lok Sabha</button>
        <button type="button" role="tab" aria-selected={chamber==="rajya_sabha"} className={chamber==="rajya_sabha"?"active":""} onClick={()=>switchChamber("rajya_sabha")}>Rajya Sabha</button>
      </div>
      <div className="heroGrid">
        <div><h1>Follow the money.<br/><em>Know your neta.</em></h1><p className="dek">India&apos;s most ambitious public record of the wealth declared by elected representatives, across assemblies, Parliament, parties and elections.</p>
          <div className="searchWrap" ref={searchWrapRef}>
            <label className="searchBox"><span aria-hidden="true">⌕</span><input id="search" aria-label="Search representatives" role="combobox" aria-expanded={suggestOpen&&Boolean(query.trim())} aria-controls="searchSuggest" aria-activedescendant={suggestOpen&&highlightIndex>=0?`suggest-${highlightIndex}`:undefined} aria-autocomplete="list" autoComplete="off" value={query} onChange={e=>{setQuery(e.target.value);setParams({show:null});setSuggestOpen(true);setHighlightIndex(-1)}} onFocus={()=>{if(query.trim())setSuggestOpen(true)}} onKeyDown={e=>{
              if(e.key==="ArrowDown"){e.preventDefault();setSuggestOpen(true);setHighlightIndex(i=>suggestions.length?(i+1)%suggestions.length:-1)}
              else if(e.key==="ArrowUp"){e.preventDefault();setSuggestOpen(true);setHighlightIndex(i=>suggestions.length?(i-1+suggestions.length)%suggestions.length:-1)}
              else if(e.key==="Enter"){e.preventDefault();const pick=suggestions[highlightIndex];if(pick)router.push(profilePath(pick));else runSearch(query)}
              else if(e.key==="Escape"){setSuggestOpen(false);setHighlightIndex(-1);(e.target as HTMLInputElement).blur()}
            }} placeholder={chamber==="all"?"Search any legislator, seat, party or state…":chamber==="assembly"?"Search an MLA, constituency, party or state…":"Search an MP, state, party…"}/>{query&&<button className="clearSearch" type="button" onClick={()=>{setQuery("");setSuggestOpen(false);setHighlightIndex(-1)}} aria-label="Clear representative search">×</button>}<kbd className="searchHint">⌘/Ctrl K</kbd></label>
            {suggestOpen&&query.trim()&&<div className="searchSuggest" role="listbox" id="searchSuggest" aria-label="Search suggestions">
              {!ready?<div className="suggestEmpty">Loading names…</div>:suggestions.length?suggestions.map((m,i)=><Link key={rowId(m)} id={`suggest-${i}`} role="option" aria-selected={i===highlightIndex} className={i===highlightIndex?"active":""} onMouseEnter={()=>setHighlightIndex(i)} href={profilePath(m)}>
                <i style={{background:parties[m.party]||"#777"}}></i>
                <span className="suggestName"><strong>{m.name}</strong><small>{HOUSE_BADGE[m.chamber]} · {m.constituency}, {m.state}</small></span>
                <b>{fmt(m.assets)}</b>
              </Link>):<div className="suggestEmpty">No matches for &ldquo;{query.trim()}&rdquo;. Try a full name, seat or party.</div>}
              {ready&&searchMatches.length>suggestions.length&&<a className="suggestFooter" href="#explore" onClick={()=>setSuggestOpen(false)}>View all {searchMatches.length.toLocaleString("en-IN")} matches in the table ↓</a>}
            </div>}
          </div>
          <div className="quick"><span>TRY</span>{(chamber==="lok_sabha"?["Narendra Modi","Guntur","BJP"]:chamber==="rajya_sabha"?["Jaya Bachchan","Telangana","BJP"]:chamber==="all"?["D K Shivakumar","Narendra Modi","Jaya Bachchan"]:["D K Shivakumar","Karnataka","BJP"]).map(x=><button key={x} type="button" onClick={()=>runSearch(x)}>{x}</button>)}</div>
        </div>
        {headline?<aside className="headlineCard"><div className="cardKicker">BIGGEST DECLARED FORTUNE</div><div className="rank">01</div><h2>{headline.name}</h2><p>{headline.chamber==="rajya_sabha"?"":`${HOUSE_BADGE[headline.chamber]} · `}{headline.constituency} · {headline.state}</p><div className="bigMoney">{fmt(headline.assets)}</div><div className={headline.historical?"rise":"rise plain"}>{headline.historical?<>{headline.growth>=0?"↗":"↘"} {Math.abs(headline.growth).toLocaleString("en-IN")}% <span>since {headline.years[0]}</span></>:<span>Declared in {headline.years.at(-1)}</span>}</div><Sparkline values={headline.values}/><Link className="headlineLink" href={profilePath(headline)}>View the full record →</Link></aside>:<aside className="headlineCard" role={(chamber==="all"?allError:dataErrors[chamberErrorKey])?"alert":"status"}><div className="cardKicker">PUBLIC RECORD SNAPSHOT</div><h2>{(chamber==="all"?allError:dataErrors[chamberErrorKey])?"Data unavailable":"Loading public records…"}</h2><p>{(chamber==="all"?allError:dataErrors[chamberErrorKey])??(chamber==="all"?"Opening MLA, Lok Sabha and Rajya Sabha indexes.":chamber==="lok_sabha"?"Opening the Lok Sabha index.":chamber==="rajya_sabha"?"Opening the Rajya Sabha sitting-MP index.":"Opening the nationwide sitting-MLA index.")}</p>{(chamber==="all"?allError:dataErrors[chamberErrorKey])&&<button onClick={()=>{if(chamber==="all"){retryData("snapshot");retryData("mpSnapshot");retryData("rsSnapshot")}else retryData(chamberErrorKey)}}>Retry data →</button>}</aside>}
      </div>
      <div className="ticker"><span>IN NUMBERS</span><div><b>{recordTotal?fmt(netWorthTotal):((chamber==="all"?allError:dataErrors[chamberErrorKey])?"Unavailable":"Loading")}</b><small>known declared net worth · liabilities available for {knownTotal.toLocaleString("en-IN")} of {recordTotal.toLocaleString("en-IN")} records</small></div>{chamber==="all"?<div><b>{(mlaCount+lsCount+rsCount).toLocaleString("en-IN")}</b><small>{mlaCount.toLocaleString("en-IN")} MLAs, {lsCount.toLocaleString("en-IN")} Lok Sabha MPs and {rsCount.toLocaleString("en-IN")} Rajya Sabha MPs</small></div>:<div><b>{chamber==="lok_sabha"?lsCount.toLocaleString("en-IN"):chamber==="rajya_sabha"?rsCount.toLocaleString("en-IN"):mlaCount.toLocaleString("en-IN")}</b><small>{chamber==="lok_sabha"?"sitting Lok Sabha MPs":chamber==="rajya_sabha"?"Rajya Sabha members analyzed":"sitting MLAs"}</small></div>}<div><b>{candidateIndex?.meta.candidateRecords.toLocaleString("en-IN")??(dataErrors.candidateIndex?"Unavailable":"Loading")}</b><small>candidate affidavits</small></div>{chamber!=="rajya_sabha"&&<div><b>{winnerTicker}</b><small>{winnerTickerLabel}</small></div>}<div><b>{historyTicker}</b><small>{historyTickerLabel}</small></div><div><b>{growthSummary.medianGrowthPct>=0?"+":"−"}{Math.abs(growthSummary.medianGrowthPct).toLocaleString("en-IN")}%</b><small>median growth since first affidavit on record · {growthSummary.count.toLocaleString("en-IN")} people · {growthSummary.medianIncrease>=0?"+":"−"}{fmt(Math.abs(growthSummary.medianIncrease))} typical rise</small></div></div>
    </section>

    <section id="explore" className="section explorer" ref={explorerSection}>
      <div className="sectionHead"><div><span className="sectionNo">01 / EXPLORE</span><h2>The wealth table</h2><p>{chamber==="all"?"Search sitting MLAs, Lok Sabha MPs and Rajya Sabha MPs in one ledger.":chamber==="lok_sabha"?"Search the 539 sitting Lok Sabha MPs. Four seats were vacant on 24 December 2026.":chamber==="rajya_sabha"?"Search 229 sitting Rajya Sabha MPs from ADR’s November 2026 report, updated to 24 December 2026.":"Search the sitting MLAs from ADR’s December 2026 report, updated to 24 December 2026."}</p></div><div className="dataStamp"><i></i> {ready&&(query.trim()||state!=="All India")?`${filtered.length.toLocaleString("en-IN")} OF ${recordTotal.toLocaleString("en-IN")} RECORDS`:chamber==="all"?`ALL DATASETS · ${recordTotal.toLocaleString("en-IN")} RECORDS`:chamber==="lok_sabha"?`SITTING LOK SABHA MPS · ${mpSnapshot?`${mpSnapshot.meta.recordCount.toLocaleString("en-IN")} RECORDS`:(dataErrors.mpSnapshot?"DATA UNAVAILABLE":"LOADING")}`:chamber==="rajya_sabha"?`ADR RAJYA SABHA · ${rsSnapshot?`${rsSnapshot.meta.recordCount.toLocaleString("en-IN")} OF 232 ANALYZED`:(dataErrors.rsSnapshot?"DATA UNAVAILABLE":"LOADING")}`:`ADR NATIONAL REPORT · ${snapshot?`${snapshot.meta.recordCount.toLocaleString("en-IN")} RECORDS`:(dataErrors.snapshot?"DATA UNAVAILABLE":"LOADING")}`}</div></div>
      {ready&&query.trim()&&<div className="searchNote"><p>{filtered.length.toLocaleString("en-IN")} {filtered.length===1?"match":"matches"} for <b>{query.trim()}</b>{state!=="All India"&&` in ${state}`}</p><button type="button" onClick={()=>{setQuery("");setParams({show:null})}}>Clear search</button></div>}
      <div className="toolbar"><div className="stateTabs">{(chamber==="lok_sabha"?["All India","Uttar Pradesh","Maharashtra","West Bengal","Bihar"]:chamber==="rajya_sabha"?["All India","Uttar Pradesh","Maharashtra","Tamil Nadu","Gujarat"]:["All India","Karnataka","Maharashtra","Telangana","Andhra Pradesh"]).map(s=><button className={state===s?"active":""} onClick={()=>setState(s)} key={s}>{s}</button>)}</div><select value={state} onChange={e=>setState(e.target.value)} aria-label="Select state">{states.map(s=><option key={s}>{s}</option>)}</select></div>
      {chamber!=="all"&&dataErrors[chamberErrorKey]&&!activeSnapshot&&<div className="empty" role="alert"><p>The {chamberLabel} index could not be loaded: {dataErrors[chamberErrorKey]}</p><button className="outline" onClick={()=>retryData(chamberErrorKey)}>Retry national data</button></div>}
      {chamber==="all"&&allError&&<div className="empty" role="alert"><p>Some records could not be loaded, so this list is incomplete: {allError}</p><button className="outline" onClick={()=>{retryData("snapshot");retryData("mpSnapshot");retryData("rsSnapshot")}}>Retry national data</button></div>}
      <div className="tableWrap"><table className="wealthTable"><thead><tr><th>#</th><th className="wide">House</th><th>Representative</th><th className="wide">Constituency</th><th aria-sort={sort==="assets"?"descending":"none"}><button onClick={()=>setSort("assets")}>Declared assets {sort==="assets"?"↓":""}</button></th><th className="wide" aria-sort={sort==="liabilities"?"descending":"none"}><button onClick={()=>setSort("liabilities")}>Liabilities {sort==="liabilities"?"↓":""}</button></th>{chamber==="assembly"&&<th className="wide" aria-sort={sort==="growth"?"descending":"none"}><button onClick={()=>setSort("growth")}>Growth {sort==="growth"?"↓":""}</button></th>}<th className="wide">Trail</th></tr></thead><LinkRows>{filtered.slice(0,mlaLimit).map((m,i)=><tr key={rowId(m)}><td className="muted">{i+1}</td><td className="wide"><span className="houseBadge">{HOUSE_BADGE[m.chamber]}</span></td><td><Link className="personLink" href={profilePath(m)}>{m.name}</Link><span className="party"><i style={{background:parties[m.party]||"#777"}}></i>{m.party}</span><span className="narrow">{m.chamber==="rajya_sabha"?`Rajya Sabha, ${m.state}`:`${HOUSE_BADGE[m.chamber]}, ${m.constituency}, ${m.state}`}</span></td><td className="wide"><strong>{m.constituency}</strong><span>{m.state}</span></td><td className="money">{fmt(m.assets)}</td><td className="wide">{fmt(m.liabilities)}</td>{chamber==="assembly"&&<td className="wide"><span className={!m.historical?"muted":m.growth>=0?"positive":"negative"}>{!m.historical?"n/a":`${m.growth>=0?"↗":"↘"} ${Math.abs(m.growth).toLocaleString("en-IN")}%`}</span></td>}<td className="wide"><Sparkline values={m.values} color={parties[m.party]}/><Link className="rowLink" href={profilePath(m)}>Full record</Link></td></tr>)}</LinkRows></table>{ready&&filtered.length===0&&<div className="empty">No matching records. Try a broader search.</div>}{!people.length&&!dataErrors[chamberErrorKey]&&<div className="empty" role="status">Loading the national representative index…</div>}</div>
      <p className="tableNote">Showing {Math.min(mlaLimit,filtered.length).toLocaleString("en-IN")} of {(fromPage?recordTotal:filtered.length).toLocaleString("en-IN")} representatives · Select a name to open the full record.</p>
      {mlaLimit<filtered.length&&<button className="loadMore" onClick={()=>setParams({show:Math.min(mlaLimit+24,filtered.length)})}>Load more representatives</button>}
    </section>

    <section id="profile" className="profile section">
      {active?<>
      <div className="profileTop"><div><span className="sectionNo">02 / DECLARATION TRAIL</span><div className="personTitle"><div className="monogram">{active.name.split(" ").filter(x=>x.length>1).slice(0,2).map(x=>x[0]).join("")}</div><div><h2>{active.name}</h2><p><span className="houseBadge">{HOUSE_BADGE[active.chamber]}</span> <b>{active.party}</b> · {active.constituency}, {active.state}</p></div></div></div></div>
      <div className="profileGrid"><div className="timelineCard"><div className="cardTitle"><h3>{!active.historical?"Declared asset snapshot":"Declared assets over time"}</h3><span>₹ crore</span></div><div className="barChart">{active.values.map((v,i)=>{const max=Math.max(...active.values);return <div className="barCol" key={`${active.years[i]}-${i}`}><b>{fmt(v)}</b><div className="bar" style={{height:`${Math.max(8,(v/max)*190)}px`}}></div><span>{active.years[i]}</span></div>})}</div><div className="growthSummary"><div><small>{!active.historical?`RANK AMONG ${HOUSE_PLURAL[active.chamber]}`:"TOTAL CHANGE"}</small><b>{!active.historical?`#${active.sourceRank}`:`${active.assets-active.values[0]>=0?"+":"−"}${fmt(Math.abs(active.assets-active.values[0])).replace("₹","")}`}</b></div><div><small>{!active.historical?"EDUCATION":"CHANGE SINCE FIRST"}</small><b>{!active.historical?(active.education||"Not listed"):`${active.growth>=0?"+":"−"}${Math.abs(active.growth).toLocaleString("en-IN")}%`}</b></div><div><small>AGE / GENDER</small><b>{formatAgeGender(active.age, active.gender)}</b></div></div></div>
        <div className="breakdown"><h3>Latest declaration</h3><div className="networth"><small>EST. DECLARED NET WORTH</small><b>{active.liabilities===null?"Unavailable":fmt(active.assets-active.liabilities)}</b><span>{active.liabilities===null?"Liabilities not available in this source":"Assets less liabilities"}</span></div><div className="stack"><div style={{width:`${active.liabilities===null?100:Math.max(5,active.assets+active.liabilities>0?active.assets/(active.assets+active.liabilities)*100:0)}%`}}></div></div><dl><div><dt>Gross assets</dt><dd>{fmt(active.assets)}</dd></div><div><dt>Liabilities</dt><dd>{fmt(active.liabilities)}</dd></div><div><dt>Pending criminal cases</dt><dd>{active.cases??"Unavailable"}</dd></div><div><dt>Affidavit year</dt><dd>{active.years.at(-1)}</dd></div></dl><Link className="profileLink" href={profilePath(active)}>Open full record →</Link><a href={active.sourceUrl||(active.chamber==="lok_sabha"?mpSnapshot?.meta.sourceUrl:active.chamber==="rajya_sabha"?rsSnapshot?.meta.sourceUrl:snapshot?.meta.sourceUrl)||"https://www.myneta.info/"} target="_blank" rel="noreferrer">{active.sourceUrl?"View source affidavit ↗":"View national source report ↗"}</a></div></div>{chamber==="assembly"&&dataErrors.history&&<div className="empty" role="alert"><p>Historical comparisons could not be loaded: {dataErrors.history}</p><button className="outline" onClick={()=>retryData("history")}>Retry history</button></div>}
      </>:<div className="empty" role={(chamber==="all"?allError:dataErrors[chamberErrorKey])?"alert":"status"}>{(chamber==="all"?allError:dataErrors[chamberErrorKey])?"The national declaration trail is unavailable.":"Loading the first declaration trail…"}</div>}
    </section>

    <section id="states" className="section states"><div className="sectionHead"><div><span className="sectionNo">03 / THE MAP</span><h2>State of wealth</h2><p>{chamber==="all"?"Total declared assets across sitting legislators in the active ledger, ranked high to low.":"Total declared assets in the active house index, ranked high to low."} <PageLink href="/map">Open the full map →</PageLink></p></div></div><div className="stateGrid"><div className="indiaPanel"><div className="mapType">INDIA</div><h3>Where political wealth concentrates</h3>{stateStats.length>2&&<p>{stateStats[0].state}, {stateStats[1].state} and {stateStats[2].state} have the highest totals.</p>}<div className="mapBlocks">{stateStats.map(s=><button key={s.state} className="mapBlock" onClick={()=>showState(s.state)}><b>{s.state}</b><span>{fmt(s.total)}</span></button>)}</div><small>Tap a state to filter the wealth table</small></div><div className="stateRanks">{stateStats.map((s,i)=><button type="button" key={s.state} onClick={()=>showState(s.state)}><span>{String(i+1).padStart(2,"0")}</span><div><b>{s.state}</b><small>{s.count} indexed · avg {fmt(s.avg)}</small></div><div className="rankBar"><i style={{width:`${(s.total/(stateStats[0]?.total||1))*100}%`}}></i></div><strong>{fmt(s.total)}</strong></button>)}</div></div></section>

    <section id="analysis" className="analysis section" ref={analysisSection}><div className="sectionHead"><div><span className="sectionNo">04 / ANALYSIS</span><h2>Signals in the declarations</h2></div></div><div className="storyGrid"><article className="leadStory"><span>{chamber==="assembly"?"WEALTH VELOCITY":"NET WORTH"}</span><h3>{chamber==="assembly"?"The affidavit-to-affidavit jump":chamber==="all"?"Total declared net worth":`Total declared net worth in the ${chamber==="lok_sabha"?"Lok Sabha":"Rajya Sabha"}`}</h3><div className={chamber==="assembly"?"storyNumber":"storyNumber money"}>{chamber==="assembly"?(history?medianGrowth:"…"):(allData.length?fmt(totalDeclaredNetWorth):"…")}{chamber==="assembly"&&history&&<sup>%</sup>}</div><p>{chamber==="assembly"?(history?`Median rise from one affidavit to the next, across ${history.meta.comparisonCount.toLocaleString("en-IN")} comparisons. The ${growthSummary.medianGrowthPct>=0?"+":"−"}${Math.abs(growthSummary.medianGrowthPct)}% at the top of this page counts from each MLA’s first affidavit, so it often covers several elections.`:"Historical comparisons load as this section approaches."):(allData.length?`Sum of assets minus liabilities for ${knownNetWorthData.length.toLocaleString("en-IN")} of ${allData.length.toLocaleString("en-IN")} ${chamberLabel}; records without published liabilities are excluded.`:`${chamberLabel} totals appear when the snapshot loads.`)}</p><div className="miniLegend"><i></i> {chamber==="assembly"?"Growth between consecutive affidavits":"Only records with both values"}</div></article><article><span>PARTY LENS</span><h3>Total assets by party</h3>{partyStats.slice(0,6).map(item=><div className="partyBar" key={item.party}><b>{item.party}</b><div><i style={{width:`${(item.total/largestPartyTotal)*100}%`,background:item.color}}></i></div><span className="partyStat"><strong>{fmt(item.total)}</strong><small>n={item.count} · avg {fmt(item.avg)}</small></span></div>)}</article></div></section>

    <section id="candidates" className="candidateDb section" ref={candidateSection}>
      <div className="sectionHead"><div><span className="sectionNo">05 / IMPORTED DATABASE</span><h2>Candidate affidavits in the imported archive.</h2><p>Search MyNeta-analyzed records imported from discovered election folders.</p></div><div className="dataStamp"><i></i> {candidateIndex?`${candidateIndex.meta.candidateRecords.toLocaleString("en-IN")} RECORDS · ${candidateIndex.meta.electionFolders} IMPORTED FOLDERS`:(dataErrors.candidateIndex?"DATABASE UNAVAILABLE":"LOADING DATABASE")}</div></div>
      {dataErrors.candidateIndex&&!candidateIndex&&<div className="empty" role="alert"><p>The candidate database index could not be loaded: {dataErrors.candidateIndex}</p><button className="outline" onClick={()=>retryData("candidateIndex")}>Retry database index</button></div>}
      <div className="candidateControls"><label><span>STATE / UT</span><select value={candidateState} disabled={!candidateIndex} onChange={e=>{candidateRequest.current+=1;setParams({candidates:e.target.value,year:null});setCandidateShard(null);setCandidateLoadError("");setCandidateLimit(50)}}>{candidateIndex?.states.map(s=><option key={s.state}>{s.state}</option>)}</select></label><label><span>ELECTION</span><select value={candidateYear} disabled={!candidateIndex} onChange={e=>{candidateRequest.current+=1;setParams({candidates:candidateState,year:e.target.value});setCandidateShard(null);setCandidateLoadError("");setCandidateLimit(50)}}>{candidateElections.map(e=><option key={e.electionFolder} value={e.electionYear}>{e.electionYear} · {e.candidateCount.toLocaleString("en-IN")} candidates</option>)}</select></label><label className="candidateSearch"><span>SEARCH THIS ELECTION</span><input value={candidateQuery} disabled={!candidateShard} onChange={e=>{setCandidateQuery(e.target.value);setCandidateLimit(50)}} placeholder="Candidate, constituency or party…"/></label></div>
      <div className="candidateWorkspace"><div className="candidateList"><div className="candidateListHead"><span>{candidateShard?`${candidateShard.meta.candidateCount.toLocaleString("en-IN")} candidates in ${candidateState} ${candidateYear}`:(candidateLoadError?"Election unavailable":"Loading election…")}</span><small>Available declared assets first</small></div>{candidateResults.slice(0,candidateLimit).map(row=>{const assets=availableMoney(row.assets,row.assetsStatus);const folder=candidateShard?.meta.electionFolder??"";const member=memberLinks?.folder===folder?memberLinks.links[row.candidateId]:undefined;return <Link key={row.candidateId} prefetch={false} href={member?.latest?member.path:`/person?type=candidate&election=${encodeURIComponent(folder)}&id=${row.candidateId}`}><div><strong>{row.name}</strong><small>{row.constituency} · {row.party}{row.electionYear&&row.electionYear!==candidateYear?` · ${row.electionYear}`:""}</small></div><span>{fmt(assets===null?null:assets/1e7)} →</span></Link>})}{candidateLoadError&&<div className="empty" role="alert"><p>This election could not be loaded: {candidateLoadError}</p><button className="outline" onClick={()=>{candidateRequest.current+=1;setCandidateLoadError("");setCandidateShard(null);setCandidateAttempt(value=>value+1)}}>Retry election</button></div>}{candidateShard&&candidateResults.length===0&&<div className="empty">No candidates match this search.</div>}{candidateLimit<candidateResults.length&&<button className="loadMore" onClick={()=>setCandidateLimit(limit=>Math.min(limit+50,candidateResults.length))}>Load more candidates</button>}</div>
        </div>
    </section>

    {chamber!=="rajya_sabha"&&chamber!=="all"&&<section id="archive" className="archive section" ref={archiveSection}>
      <div className="sectionHead"><div><span className="sectionNo">06 / CONSTITUENCY ARCHIVE</span><h2>Winner records across imported elections.</h2><p>{chamber==="lok_sabha"?"Browse Lok Sabha winners by parliamentary constituency where seat history can be connected.":"Browse declared wealth and party succession where a same-seat history can be connected without ambiguity."}</p></div><div className="dataStamp"><i></i> {activeArchive?`${activeArchive.meta.winnerRecords.toLocaleString("en-IN")} WINNER RECORDS · ${activeArchive.meta.electionFolders} IMPORTED FOLDERS`:(dataErrors.archive?"ARCHIVE UNAVAILABLE":"LOADING ARCHIVE")}</div></div>
      {dataErrors.archive&&!activeArchive&&<div className="empty archiveEmpty" role="alert"><p>The constituency archive could not be loaded: {dataErrors.archive}</p><button className="outline" onClick={()=>retryData("archive")}>Retry archive</button></div>}
      <div className="archiveControls"><label><span>STATE / UT</span><select value={resolvedArchiveState} disabled={!activeArchive} onChange={e=>{setParams({seats:e.target.value,seat:null});setSeatQuery("");setSeatLimit(8)}}>{archiveStates.map(s=><option key={s}>{s}</option>)}</select></label><label className="seatSearch"><span>CONSTITUENCY</span><input value={seatQuery} disabled={!activeArchive} onChange={e=>{setSeatQuery(e.target.value);setSeatLimit(8)}} placeholder="Type a constituency name…"/></label><div className="archiveCount"><b>{seatGroups.length}</b><span>matching seat histories</span></div></div>
      <div className="seatGrid">{seatGroups.slice(0,seatLimit).map(rows=><article className="seatCard" key={`${rows[0].state}-${rows[0].normalizedConstituency}`}><header><div><span>{rows[0].state}</span><h3>{rows.at(-1)?.constituency}</h3></div><b>{rows.length} elections</b></header><div className="seatTimeline">{rows.map((row,i)=>{const assets=availableMoney(row.assets,row.assetsStatus);return <a href={publicUrl(`/person?type=candidate&election=${encodeURIComponent(row.electionFolder)}&id=${row.candidateId}`)} key={`${row.electionFolder}-${row.candidateId}`}><i className={i===rows.length-1?"current":""}></i><time dateTime={row.electionDate??undefined}>{row.electionYear}</time><div><strong>{row.name}</strong><small>{row.party} · {fmt(assets===null?null:assets/1e7)} assets</small></div><span>→</span></a>})}</div></article>)}</div>
      {seatLimit<seatGroups.length&&<button className="loadMore" onClick={()=>setSeatLimit(limit=>Math.min(limit+8,seatGroups.length))}>Load more seat histories</button>}
      {activeArchive&&seatGroups.length===0&&<div className="empty archiveEmpty">No constituency matches in {resolvedArchiveState}. Try a shorter name.</div>}
    </section>}

    {children}

    <section id="method" className="method"><div><span className="sectionNo">{chamber!=="rajya_sabha"&&chamber!=="all"?"07":"06"} / SOURCE NOTE</span><h2>Public records,<br/>carefully connected.</h2></div><div><p>NetaWorth organizes election-affidavit declarations into a searchable public ledger. Figures come from ECI, ADR and MyNeta; every record keeps its source link for verification.</p><div className="methodLinks"><a href="https://affidavit.eci.gov.in/" target="_blank" rel="noreferrer">Election Commission affidavit portal ↗</a><a href="https://adrindia.org/sites/default/files/Analysis_of_Sitting_MLAs_from_28_State_Assemblies_and_3_Union_Territories_of_India_2026_English.pdf" target="_blank" rel="noreferrer">ADR national MLA report ↗</a><a href="https://adrindia.org/sites/default/files/Analysis_of_Criminal_Background_Financial_Education_Gender_and_other_details_of_Sitting_Rajya_Sabha_MPs_November_2026_Eng.pdf" target="_blank" rel="noreferrer">ADR sitting Rajya Sabha report ↗</a><a href="https://www.myneta.info/" target="_blank" rel="noreferrer">MyNeta source archive ↗</a></div><small>The internal database contains {(candidateIndex?.meta.candidateRecords??181307).toLocaleString("en-IN")} MyNeta-analyzed candidate records imported from {(candidateIndex?.meta.electionFolders??136)} reviewed election folders through 2026. It also contains {(snapshot?.meta.recordCount??4077).toLocaleString("en-IN")} sitting MLAs from ADR’s December 2026 report (4,123 seats, 27 vacant by 24 December 2026, 19 affidavits unavailable), {(mpSnapshot?.meta.recordCount??539).toLocaleString("en-IN")} sitting Lok Sabha MPs elected in 2024 or in later by-elections (4 seats vacant), and {(rsSnapshot?.meta.recordCount??229).toLocaleString("en-IN")} of 232 sitting Rajya Sabha MPs from ADR’s November 2026 report. Four affidavits were unavailable; unpublished liabilities and case counts stay unavailable rather than becoming zero. The archive also contains {(archive?.meta.winnerRecords??17785).toLocaleString("en-IN")} imported historical-winner records through 2026 and {(history?.meta.comparisonCount??10243).toLocaleString("en-IN")} asset comparisons from 2004 to 2025. Exact-name histories are useful leads, while verified growth timelines require state, election year, normalized name and exact asset values to agree. Constituency labels remain as published and may reflect delimitation or spelling changes; ambiguous same-label winner groups are omitted rather than merged into a false seat history. Check the cited primary affidavit before investigative or legal use.</small></div></section>
    <footer><div className="brand"><Brand /></div><p>Making political money legible.</p><nav aria-label="Project information"><Link href="/about#data">Data</Link><Link href="/about#methodology">Methodology</Link><Link href="/about#corrections">Corrections</Link><Link href="/about">About</Link></nav><small><a href="https://github.com/ch-pavan/mla-networth" target="_blank" rel="noreferrer">Open source</a> · Built in the public interest · India · 2026</small></footer>
  </main></>
}
