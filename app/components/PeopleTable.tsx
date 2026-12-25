import Link from "next/link";
import LinkRows from "./LinkRows";
import { formatRupees } from "../../lib/format-money";
import { HOUSES, seatName, type HouseSegment, type Profile } from "../../lib/profiles";

export type PeopleRow = Pick<Profile, "slug" | "name" | "party" | "constituency" | "year" | "assets" | "liabilities" | "cases"> & {
  state: string;
  stateSlug: string;
};

type Props =
  | { house: HouseSegment; rows: PeopleRow[]; showState?: boolean }
  /** MLAs and MPs in one list: each row names its own house. */
  | { house?: undefined; rows: (PeopleRow & { house: HouseSegment })[]; showState?: undefined };

export default function PeopleTable(props: Props) {
  const { showState = false } = props;
  const mixed = props.house === undefined;
  const rows = props.house === undefined ? props.rows : props.rows.map((row) => ({ ...row, house: props.house }));
  const hasSeat = props.house !== "rajya-sabha";
  const hasPlace = hasSeat || showState;
  const place = (row: PeopleRow) => (hasSeat ? seatName(row.constituency ?? "") : row.state);
  const largest = Math.max(...rows.map((row) => row.assets));
  return (
    <div className={`listTable${hasPlace ? " withPlace" : ""}${mixed ? " mixedTable" : ""}`}>
      <table>
        <thead><tr><th>Rank</th><th>Name</th>{hasPlace && <th>{mixed ? "Position" : hasSeat ? "Constituency" : "State"}</th>}<th>Declared assets</th><th>Liabilities</th><th>Criminal cases</th></tr></thead>
        <LinkRows>
          {rows.map((row, position) => (
            <tr key={`${row.house}/${row.stateSlug}/${row.slug}`}>
              <td className="muted">{position + 1}</td>
              <td><Link href={`/${row.house}/${row.stateSlug}/${row.slug}`}>{row.name}</Link><span>{row.party}{hasPlace && <i className="rowPlace"> · {mixed ? `${HOUSES[row.house].member}, ${row.state}` : place(row)}</i>}</span></td>
              {mixed && <td>{HOUSES[row.house].member}<span>{row.constituency ? `${seatName(row.constituency)}, ${row.state}` : row.state}</span></td>}
              {!mixed && hasPlace && <td>{place(row)}{hasSeat && showState && <span>{row.state}</span>}</td>}
              <td className="money">{formatRupees(row.assets)}{mixed && <i className="moneyBar" style={{ width: `${(row.assets / largest) * 100}%` }} />}</td>
              <td>{formatRupees(row.liabilities, "Not listed")}</td>
              <td>{row.cases ?? "Not listed"}</td>
            </tr>
          ))}
        </LinkRows>
      </table>
    </div>
  );
}
