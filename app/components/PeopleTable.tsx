import Link from "next/link";
import LinkRows from "./LinkRows";
import { formatRupees } from "../../lib/format-money";
import { seatName, type HouseSegment, type Profile } from "../../lib/profiles";

export type PeopleRow = Pick<Profile, "slug" | "name" | "party" | "constituency" | "year" | "assets" | "liabilities" | "cases"> & {
  state: string;
  stateSlug: string;
};

export default function PeopleTable({ house, rows, showState = false }: { house: HouseSegment; rows: PeopleRow[]; showState?: boolean }) {
  const hasSeat = house !== "rajya-sabha";
  const hasPlace = hasSeat || showState;
  const place = (row: PeopleRow) => (hasSeat ? seatName(row.constituency ?? "") : row.state);
  return (
    <div className={hasPlace ? "listTable withPlace" : "listTable"}>
      <table>
        <thead><tr><th>Rank</th><th>Name</th>{hasPlace && <th>{hasSeat ? "Constituency" : "State"}</th>}<th>Declared assets</th><th>Liabilities</th><th>Criminal cases</th></tr></thead>
        <LinkRows>
          {rows.map((row, position) => (
            <tr key={`${row.stateSlug}/${row.slug}`}>
              <td className="muted">{position + 1}</td>
              <td><Link href={`/${house}/${row.stateSlug}/${row.slug}`}>{row.name}</Link><span>{row.party}{hasPlace && <i className="rowPlace"> · {place(row)}</i>}</span></td>
              {hasPlace && <td>{place(row)}{hasSeat && showState && <span>{row.state}</span>}</td>}
              <td className="money">{formatRupees(row.assets)}</td>
              <td>{formatRupees(row.liabilities, "Not listed")}</td>
              <td>{row.cases ?? "Not listed"}</td>
            </tr>
          ))}
        </LinkRows>
      </table>
    </div>
  );
}
