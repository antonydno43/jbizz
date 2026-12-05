import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader, Stat, one, type SP } from "@/components/ui";
import { RANGE_PRESETS, resolveRange, todayInTz, type RangePreset } from "@/lib/dates";
import { formatMoney, formatRateBp } from "@/lib/money";
import { requireContext } from "@/server/auth/context";
import { taxSummary } from "@/server/domain/reports";

export const metadata: Metadata = { title: "GST summary" };

export default async function TaxSummary({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const ctx = await requireContext("reports.read");
  const p = one(sp.range) as RangePreset | undefined;
  const preset: RangePreset = p && RANGE_PRESETS.includes(p) ? p : "this_month";
  const range = resolveRange(preset, todayInTz(ctx.org.timezone), ctx.org.fyStartMonth, { from: one(sp.from), to: one(sp.to) });
  const { totals, hsn } = await taxSummary(ctx.org.id, range);
  const fmt = (n: number) => formatMoney(n, ctx.org.currency);
  return (
    <>
      <PageHeader title="GST summary" description={`Output tax on sent, paid and overdue invoices · ${range.label} (${range.from} → ${range.to}). Reference only — verify before filing.`} />
      <nav className="mb-4 flex flex-wrap gap-2" aria-label="Date range">{(["this_month", "last_month", "this_quarter", "this_fy"] as const).map((r) => <Link key={r} className={`btn btn-sm ${r === preset ? "btn-primary" : ""}`} href={`?range=${r}`}>{r.replace("_", " ")}</Link>)}</nav>
      <div className="grid-cards mb-4"><Stat label="Taxable value" value={fmt(totals.taxable)} hint={`${totals.n} invoice(s)`} /><Stat label="CGST" value={fmt(totals.cgst)} /><Stat label="SGST" value={fmt(totals.sgst)} /><Stat label="IGST" value={fmt(totals.igst)} /></div>
      <section className="glass table-wrap"><table className="table"><thead><tr><th>HSN/SAC</th><th>Rate</th><th className="num">Taxable</th><th className="num">CGST</th><th className="num">SGST</th><th className="num">IGST</th></tr></thead>
        <tbody>{hsn.length === 0 ? <tr><td colSpan={6} className="muted">No taxable invoices in this period.</td></tr> : hsn.map((h) => <tr key={`${h.hsn}-${h.rate}`}><td>{h.hsn}</td><td>{formatRateBp(h.rate)}</td><td className="num">{fmt(h.taxable)}</td><td className="num">{fmt(h.cgst)}</td><td className="num">{fmt(h.sgst)}</td><td className="num">{fmt(h.igst)}</td></tr>)}</tbody></table></section>
    </>
  );
}
