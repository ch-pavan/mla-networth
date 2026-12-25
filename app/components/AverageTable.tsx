import Link from "next/link";
import type { ReactNode } from "react";
import LinkRows from "./LinkRows";
import type { Averages } from "../../lib/all-people";
import { formatRupees } from "../../lib/format-money";

export type AverageRow = Averages & { name: string; href?: string };

export default function AverageTable({ label, members, rows }: { label: string; members: string; rows: AverageRow[] }) {
  const largest = Math.max(...rows.map((row) => row.average));
  const body: ReactNode = rows.map((row) => (
    <tr key={row.name}>
      <td>{row.href ? <Link href={row.href}>{row.name}</Link> : <b>{row.name}</b>}<span className="countBelow">{row.count.toLocaleString("en-IN")} {members}</span></td>
      <td className="extra">{row.count.toLocaleString("en-IN")}</td>
      <td className="money">{formatRupees(row.average)}<i className="moneyBar" style={{ width: `${Math.max(0, row.average / largest) * 100}%` }} /></td>
      <td className="money">{formatRupees(row.middle)}</td>
      <td className="extra">{formatRupees(row.assets)}</td>
      <td className="extra">{formatRupees(row.liabilities)}</td>
    </tr>
  ));
  return (
    <div className="listTable averageTable">
      <table>
        <thead><tr><th>{label}</th><th className="extra">Members</th><th>Average net worth</th><th>Middle member</th><th className="extra">Average assets</th><th className="extra">Average liabilities</th></tr></thead>
        {rows.every((row) => row.href) ? <LinkRows>{body}</LinkRows> : <tbody>{body}</tbody>}
      </table>
    </div>
  );
}
