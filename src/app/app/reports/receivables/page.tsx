import type { Metadata } from "next";
import Link from "next/link";
import { Empty, PageHeader, Stat } from "@/components/ui";
import { todayInTz } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { requireContext } from "@/server/auth/context";
import { refreshOverdue } from "@/server/domain/invoices";
import { receivablesAgeing } from "@/server/domain/reports";

export const metadata: Metadata = { title: "Receivables ageing" };
const BUCKETS = ["Current", "1–30", "31–60", "61–90", "90+"];

export default async function Receivables() {
  const ctx = await requireContext("reports.read");
  const today = todayInTz(ctx.org.timezone);
  await refreshOverdue(ctx.org.id, today);
  const rows = await receivablesAgeing(ctx.org.id, today);
  const fmt = (n: number) => formatMoney(n, ctx.org.currency);
  return (
    <>
      <PageHeader title="Receivables ageing" description={`Outstanding invoices as of ${today}, by days past due.`} />
      <div className="grid-cards mb-4">{BUCKETS.map((b) => <Stat key={b} label={b === "Current" ? "Not yet due" : `${b} days`} value={fmt(rows.filter((r) => r.bucket === b).reduce((a, r) => a + r.outstandingMinor, 0))} hint={`${rows.filter((r) => r.bucket === b).length} invoice(s)`} tone={b === "90+" && rows.some((r) => r.bucket === b) ? "danger" : undefined} />)}</div>
      {rows.length === 0 ? <Empty title="Nothing outstanding" text="All sent invoices are paid." /> : (
        <div className="glass table-wrap"><table className="table"><thead><tr><th>Invoice</th><th>Customer</th><th>Due</th><th>Bucket</th><th className="num">Outstanding</th></tr></thead>
          <tbody>{rows.map((r) => <tr key={r.id}><td><Link href={`/app/sales/invoices/${r.id}`}>{r.number}</Link></td><td>{r.customer}</td><td>{r.dueDate}</td><td>{r.bucket}</td><td className="num">{fmt(r.outstandingMinor)}</td></tr>)}</tbody></table></div>
      )}
    </>
  );
}
