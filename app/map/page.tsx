"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import IndiaMap, { type MapView, type SeatRow, type StateAggregate } from "../components/IndiaMap";
import { SiteHeader } from "../components/SiteChrome";
import { fetchJson, keptJson } from "../../lib/fetch-json";
import { seatName, toMapStateName } from "../../lib/geo-names";
import { formatRupees } from "../../lib/format-money";
import { HOUSE_SEGMENT, profilePath, type House } from "../../lib/profile-url";
import { publicUrl } from "../../lib/public-url";
import { HOUSE_BADGE } from "../../lib/representatives";
import { useUrlState } from "../../lib/url-state";

type AdrRecord = {
  rank: number;
  state: string;
  constituency: string;
  name: string;
  party: string;
  assets: number | null;
  electionFolder?: string;
  candidateId?: number;
  candidateUrl?: string;
};

type AdrSnapshot = {
  meta: { recordCount: number; sourceUrl: string; published: string; note: string };
  records: AdrRecord[];
};

type ChamberSeat = SeatRow & { chamber: "assembly" | "lok_sabha" | "rajya_sabha" };

const FILES = {
  mla: publicUrl("/data/adr-sitting-mlas.json"),
  ls: publicUrl("/data/lok-sabha-sitting-mps.json"),
  rs: publicUrl("/data/rajya-sabha-sitting-mps.json"),
};

function recordsToSeats(
  records: AdrRecord[] | undefined,
  chamber: ChamberSeat["chamber"],
  sourceUrl?: string,
): ChamberSeat[] {
  return (records ?? []).map((record) => ({
    rank: record.rank,
    state: toMapStateName(record.state),
    constituency: record.constituency || (chamber === "rajya_sabha" ? "Rajya Sabha" : record.constituency),
    name: record.name,
    party: record.party,
    assets: typeof record.assets === "number" && Number.isFinite(record.assets) ? record.assets : null,
    chamber,
    electionFolder: record.electionFolder,
    candidateId: record.candidateId,
    candidateUrl: record.candidateUrl,
    sourceUrl: record.candidateUrl || sourceUrl,
  }));
}

function buildSeatsByState(seats: ChamberSeat[]): Record<string, ChamberSeat[]> {
  const map: Record<string, ChamberSeat[]> = {};
  for (const seat of seats) {
    (map[seat.state] ??= []).push(seat);
  }
  for (const list of Object.values(map)) {
    list.sort((a, b) => {
      if (a.assets === null) return b.assets === null ? a.name.localeCompare(b.name) : 1;
      if (b.assets === null) return -1;
      return b.assets - a.assets;
    });
  }
  return map;
}

function buildAggregates(seatsByState: Record<string, ChamberSeat[]>, withBreakdown = false): StateAggregate[] {
  return Object.entries(seatsByState)
    .map(([state, seats]) => {
      const byChamber: NonNullable<StateAggregate["byChamber"]> = {
        assembly: { totalAssets: 0, count: 0, knownCount: 0 },
        lok_sabha: { totalAssets: 0, count: 0, knownCount: 0 },
        rajya_sabha: { totalAssets: 0, count: 0, knownCount: 0 },
      };
      let totalAssets = 0;
      let knownCount = 0;
      for (const seat of seats) {
        byChamber[seat.chamber].count += 1;
        if (seat.assets === null) continue;
        totalAssets += seat.assets;
        knownCount += 1;
        byChamber[seat.chamber].totalAssets += seat.assets;
        byChamber[seat.chamber].knownCount += 1;
      }
      return {
        state,
        totalAssets,
        count: seats.length,
        knownCount,
        ...(withBreakdown ? { byChamber } : {}),
      };
    })
    .sort((a, b) => b.totalAssets - a.totalAssets);
}

export default function MapPage() {
  const router = useRouter();
  const [params, setParams] = useUrlState();
  const mapRef = useRef<HTMLDivElement | null>(null);
  const listRef = useRef<HTMLElement | null>(null);
  const [mlaSnapshot, setMlaSnapshot] = useState(() => keptJson<AdrSnapshot>(FILES.mla));
  const [lsSnapshot, setLsSnapshot] = useState(() => keptJson<AdrSnapshot>(FILES.ls));
  const [rsSnapshot, setRsSnapshot] = useState(() => keptJson<AdrSnapshot>(FILES.rs));
  const [error, setError] = useState("");
  const mapView: MapView = (Object.keys(HOUSE_SEGMENT) as House[]).find((house) => HOUSE_SEGMENT[house] === params.get("house")) ?? "aggregate";
  const activeState = params.get("state");

  useEffect(() => {
    const controller = new AbortController();
    void Promise.all([
      fetchJson<AdrSnapshot>(FILES.mla, controller.signal, true),
      fetchJson<AdrSnapshot>(FILES.ls, controller.signal, true),
      fetchJson<AdrSnapshot>(FILES.rs, controller.signal, true),
    ])
      .then(([mla, ls, rs]) => {
        setMlaSnapshot(mla);
        setLsSnapshot(ls);
        setRsSnapshot(rs);
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Could not load sitting legislator data");
      });
    return () => controller.abort();
  }, []);

  const mlaSeats = useMemo(
    () => recordsToSeats(mlaSnapshot?.records, "assembly", mlaSnapshot?.meta.sourceUrl),
    [mlaSnapshot],
  );
  const lsSeats = useMemo(
    () => recordsToSeats(lsSnapshot?.records, "lok_sabha", lsSnapshot?.meta.sourceUrl),
    [lsSnapshot],
  );
  const rsSeats = useMemo(
    () => recordsToSeats(rsSnapshot?.records, "rajya_sabha", rsSnapshot?.meta.sourceUrl),
    [rsSnapshot],
  );

  const activeSeats = useMemo(() => {
    if (mapView === "assembly") return mlaSeats;
    if (mapView === "lok_sabha") return lsSeats;
    if (mapView === "rajya_sabha") return rsSeats;
    return [...mlaSeats, ...lsSeats, ...rsSeats];
  }, [mapView, mlaSeats, lsSeats, rsSeats]);

  const seatsByState = useMemo(() => buildSeatsByState(activeSeats), [activeSeats]);
  const stateAggregates = useMemo(
    () => buildAggregates(seatsByState, mapView === "aggregate"),
    [seatsByState, mapView],
  );
  const nationalTotal = useMemo(
    () => stateAggregates.reduce((sum, row) => sum + row.totalAssets, 0),
    [stateAggregates],
  );
  const nationalKnownCount = useMemo(
    () => stateAggregates.reduce((sum, row) => sum + row.knownCount, 0),
    [stateAggregates],
  );

  const panelSeats = activeState ? (seatsByState[activeState] ?? []).slice(0, 40) : [];
  const selectedAggregate = activeState
    ? stateAggregates.find((row) => row.state === activeState) ?? null
    : null;

  const heroCopy = (() => {
    if (mapView === "aggregate") {
      return activeState
        ? "Declared assets of sitting MLAs, Lok Sabha MPs and Rajya Sabha MPs in this state."
        : "States are colored by the sum of declared assets across all three datasets. Tap a state for the breakdown.";
    }
    if (mapView === "assembly") {
      return activeState
        ? "Each assembly constituency is colored by that sitting MLA’s declared assets."
        : "States are colored by sitting-MLA declared assets. Tap a state to open constituencies.";
    }
    if (mapView === "lok_sabha") {
      return activeState
        ? "Each parliamentary constituency is colored by its sitting MP’s declared assets."
        : "States are colored by the declared assets of sitting Lok Sabha MPs. Tap a state to open constituencies.";
    }
    return activeState
      ? "Analyzed Rajya Sabha MPs from this state, ranked by declared assets."
      : "States are colored by declared assets from 229 sitting Rajya Sabha MPs. Tap a state to list records.";
  })();

  const recordCount = mapView === "assembly"
    ? mlaSnapshot?.meta.recordCount
    : mapView === "lok_sabha"
      ? lsSnapshot?.meta.recordCount
      : mapView === "rajya_sabha"
        ? rsSnapshot?.meta.recordCount
        : (mlaSnapshot && lsSnapshot && rsSnapshot)
          ? mlaSnapshot.meta.recordCount + lsSnapshot.meta.recordCount + rsSnapshot.meta.recordCount
          : undefined;

  const setMapView = (view: MapView) => setParams({ house: view === "aggregate" ? null : HOUSE_SEGMENT[view] });
  /** Opens a state, or all of India. On narrow screens the list sits below the map, so the page moves to the one that changed. */
  const openState = (state: string | null, view: MapView = mapView) => {
    setParams({ state, house: view === "aggregate" ? null : HOUSE_SEGMENT[view] }, true);
    if (!window.matchMedia("(max-width:900px)").matches) return;
    const changed = state && (view === "aggregate" || view === "rajya_sabha") ? listRef : mapRef;
    window.requestAnimationFrame(() => changed.current?.scrollIntoView());
  };
  const openSeat = (seat: SeatRow) => router.push(profilePath(seat as ChamberSeat));
  const displayAssets = (value: number | null) => value === null ? "Not available" : formatRupees(value);
  const selectedAssets = selectedAggregate?.knownCount ? formatRupees(selectedAggregate.totalAssets) : "Not available";
  const nationalAssets = nationalKnownCount ? formatRupees(nationalTotal) : "Not available";

  return (
    <>
      <a className="skipLink" href="#main-content">Skip to map</a>
      <main className="mapPage" id="main-content">
        <SiteHeader current="/map" />

        <section className="mapHero">
          <span className="sectionNo">MAP / AGGREGATE WEALTH</span>
          <h1>{activeState ? activeState : "India"}</h1>
          <p>{heroCopy}</p>
          <div className="chamberSwitch" role="group" aria-label="Map view">
            <button type="button" aria-pressed={mapView === "aggregate"} className={mapView === "aggregate" ? "active" : ""} onClick={() => setMapView("aggregate")}>Aggregate</button>
            <button type="button" aria-pressed={mapView === "assembly"} className={mapView === "assembly" ? "active" : ""} onClick={() => setMapView("assembly")}>Assemblies</button>
            <button type="button" aria-pressed={mapView === "lok_sabha"} className={mapView === "lok_sabha" ? "active" : ""} onClick={() => setMapView("lok_sabha")}>Lok Sabha</button>
            <button type="button" aria-pressed={mapView === "rajya_sabha"} className={mapView === "rajya_sabha" ? "active" : ""} onClick={() => setMapView("rajya_sabha")}>Rajya Sabha</button>
          </div>
          <div className="mapHeroStats">
            <div>
              <b>{recordCount != null ? (activeState ? selectedAssets : nationalAssets) : "…"}</b>
              <small>{activeState ? "state aggregate assets" : "national aggregate assets"}</small>
            </div>
            <div>
              <b>{activeState ? (seatsByState[activeState]?.length ?? 0).toLocaleString("en-IN") : (recordCount?.toLocaleString("en-IN") ?? "…")}</b>
              <small>{activeState ? "records in view" : "records indexed"}</small>
            </div>
            <div>
              <b>{(activeState ? (selectedAggregate?.knownCount ?? 0) : nationalKnownCount).toLocaleString("en-IN")}</b>
              <small>asset amounts available</small>
            </div>
          </div>
        </section>

        {error && <div className="empty mapPageError" role="alert"><p>{error}</p></div>}

        <section className="mapWorkspace">
          <div className="mapHolder" ref={mapRef}>
            <IndiaMap
              mapView={mapView}
              stateAggregates={stateAggregates}
              seatsByState={seatsByState}
              activeState={activeState}
              onSelectState={openState}
              onSelectSeat={openSeat}
            />
          </div>

          <aside className="mapRanks" key={`${mapView}:${activeState}`} ref={listRef} aria-label={activeState ? "Seat ranking" : "State ranking"}>
            <header>
              {activeState && <button type="button" className="listBack" onClick={() => openState(null)}>← All India</button>}
              <span>{activeState
                ? mapView === "aggregate"
                  ? "DATASET BREAKDOWN"
                  : mapView === "lok_sabha"
                    ? "CONSTITUENCIES / MPS"
                    : mapView === "assembly"
                      ? "CONSTITUENCIES / MLAS"
                      : "RAJYA SABHA MPS"
                : "STATES BY TOTAL ASSETS"}</span>
              <h2>{activeState ? activeState : "Where the pile sits"}</h2>
            </header>
            {activeState && mapView === "aggregate" && selectedAggregate?.byChamber ? (
              <>
                <ol className="mapHouses">
                  {([
                    ["assembly", "State assemblies", selectedAggregate.byChamber.assembly],
                    ["lok_sabha", "Lok Sabha", selectedAggregate.byChamber.lok_sabha],
                    ["rajya_sabha", "Rajya Sabha", selectedAggregate.byChamber.rajya_sabha],
                  ] as const).map(([key, label, chamber]) => (
                    <li key={key}>
                      <button type="button" onClick={() => openState(activeState, key)}>
                        <div>
                          <b>{label}</b>
                          <small>{chamber.knownCount.toLocaleString("en-IN")} of {chamber.count.toLocaleString("en-IN")} amounts · open {key === "rajya_sabha" ? "list" : "map"}</small>
                        </div>
                        <em>{chamber.knownCount ? formatRupees(chamber.totalAssets) : "Not available"}</em>
                      </button>
                    </li>
                  ))}
                </ol>
                <h3>Highest declared assets</h3>
                <ol>
                  {panelSeats.slice(0, 12).map((seat, index) => (
                    <li key={`${seat.chamber}-${seat.rank}-${seat.constituency}`}>
                      <Link href={profilePath(seat)}>
                        <span>{String(index + 1).padStart(2, "0")}</span>
                        <div>
                          <b>{seat.name}</b>
                          <small>{HOUSE_BADGE[seat.chamber]} · {seatName(seat.constituency)} · {seat.party}</small>
                        </div>
                        <em>{displayAssets(seat.assets)}</em>
                      </Link>
                    </li>
                  ))}
                </ol>
              </>
            ) : activeState ? (
              panelSeats.length ? <ol>
                {panelSeats.map((seat, index) => (
                  <li key={`${seat.chamber}-${seat.rank}-${seat.constituency}`}>
                    <Link href={profilePath(seat)}>
                      <span>{String(index + 1).padStart(2, "0")}</span>
                      <div>
                        <b>{seatName(seat.constituency)}</b>
                        <small>{seat.name} · {seat.party}</small>
                      </div>
                      <em>{displayAssets(seat.assets)}</em>
                    </Link>
                  </li>
                ))}
              </ol> : <div className="mapRanksEmpty">
                <b>No records in this view</b>
                <p>{activeState} stays selected while you switch houses.</p>
                <button type="button" onClick={() => openState(null)}>Return to All India</button>
              </div>
            ) : (
              <ol>
                {stateAggregates.map((row, index) => (
                  <li key={row.state}>
                    <button type="button" onClick={() => openState(row.state)}>
                      <span>{String(index + 1).padStart(2, "0")}</span>
                      <div>
                        <b>{row.state}</b>
                        <small>{row.knownCount.toLocaleString("en-IN")} of {row.count.toLocaleString("en-IN")} amounts</small>
                      </div>
                      <em>{row.knownCount ? formatRupees(row.totalAssets) : "Not available"}</em>
                    </button>
                  </li>
                ))}
              </ol>
            )}
          </aside>
        </section>
      </main>
    </>
  );
}
