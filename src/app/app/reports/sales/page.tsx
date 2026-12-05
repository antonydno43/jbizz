import type { Metadata } from "next";
import Link from "next/link";
import { BarChart } from "@/components/charts";
import { PageHeader, Stat, one, type SP } from "@/components/ui";
import { RANGE_PRESETS, resolveRange, todayInTz, type RangePreset } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { requireContext } from "@/server/auth/context";
import { dashboardMetrics } from "@/server/domain/reports";

export const metadata: Metadata = { title: "Sales report" };

export default async function SalesReport({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const ctx = await requireContext("reports.read");
  const today = todayInTz(ctx.org.timezone);
  const p = one(sp.range) as RangePreset | undefined;
  const preset: RangePreset = p && RANGE_PRESETS.includes(p) ? p : "this_month";
  const range = resolveRange(preset, today, ctx.org.fyStartMonth, { from: one(sp.from), to: one(sp.to) });
  const m = await dashboardMetrics(ctx.org.id, range, today);
  const fmt = (n: number) => formatMoney(n, ctx.org.currency);
  const delta = m.prevSales.total > 0 ? Math.round(((m.sales.total - m.prevSales.total) * 100) / m.prevSales.total) : null;
  return (
    <>
      <PageHeader title="Sales report" description={`${range.label} (${range.from} → ${range.to})`} actions={<a className="btn" href={`/api/export/invoices?from=${range.from}&to=${range.to}`}>Export CSV</a>} />
      <nav className="mb-4 flex flex-wrap gap-2" aria-label="Date range">{RANGE_PRESETS.filter((r) => r !== "custom").map((r) => <Link key={r} className={`btn btn-sm ${r === preset ? "btn-primary" : ""}`} href={`?range=${r}`}>{r.replace("_", " ")}</Link>)}</nav>
      <div className="grid-cards mb-4"><Stat label="Sales" value={fmt(m.sales.total)} hint={delta === null ? "No previous period data" : `${delta >= 0 ? "▲" : "▼"} ${Math.abs(delta)}% vs previous period`} /><Stat label="Invoices" value={m.sales.n} /><Stat label="Tax collected" value={fmt(m.sales.tax)} /><Stat label="Collected" value={fmt(m.collectedMinor)} /></div>
      <section className="glass card mb-4"><h2 className="mb-2 font-bold">Sales by day</h2><BarChart label="Sales by day" format={fmt} data={m.series.map((s) => ({ label: s.date, value: s.v }))} /></section>
      <section className="glass table-wrap"><table className="table"><thead><tr><th>Date</th><th className="num">Sales</th></tr></thead><tbody>{m.series.length === 0 ? <tr><td colSpan={2} className="muted">No sales in this period.</td></tr> : m.series.map((s) => <tr key={s.date}><td>{s.date}</td><td className="num">{fmt(s.v)}</td></tr>)}</tbody></table></section>
    </>
  );
}
