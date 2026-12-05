import type { Metadata } from "next";
import Link from "next/link";
import { BarChart, HBars } from "@/components/charts";
import { Empty, Flash, PageHeader, Stat, one, type SP } from "@/components/ui";
import { composeBriefing } from "@/engine/jai/briefing";
import { RANGE_PRESETS, resolveRange, todayInTz, type RangePreset } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { requireContext } from "@/server/auth/context";
import { refreshOverdue } from "@/server/domain/invoices";
import { dashboardMetrics } from "@/server/domain/reports";

export const metadata: Metadata = { title: "Dashboard" };
const LABELS: Record<RangePreset, string> = { today: "Today", yesterday: "Yesterday", this_week: "This week", last_week: "Last week", this_month: "This month", last_month: "Last month", this_quarter: "This quarter", this_fy: "This FY", custom: "Custom" };

export default async function Dashboard({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const ctx = await requireContext("dashboard.read");
  const org = ctx.org;
  const today = todayInTz(org.timezone);
  await refreshOverdue(org.id, today);
  const presetRaw = one(sp.range) as RangePreset | undefined;
  const preset: RangePreset = presetRaw && RANGE_PRESETS.includes(presetRaw) ? presetRaw : "this_month";
  const range = resolveRange(preset, today, org.fyStartMonth, { from: one(sp.from), to: one(sp.to) });
  const m = await dashboardMetrics(org.id, range, today);
  const fmt = (n: number) => formatMoney(n, org.currency);
  const empty = m.sales.n === 0 && m.contactCount === 0 && m.newLeads === 0;
  const briefing = composeBriefing({ rangeLabel: range.label, salesMinor: m.sales.total, prevSalesMinor: m.prevSales.total, collectedMinor: m.collectedMinor, pendingMinor: m.pendingMinor, overdueMinor: m.overdueMinor, overdueCount: m.overdueCount, newLeads: m.newLeads, lowStockCount: m.lowStock.length, openTasks: m.upcoming.length }, fmt);
  const cash = m.collectedMinor - m.expenseMinor;

  return (
    <>
      <PageHeader title={`Welcome, ${ctx.user.name.split(" ")[0]}`} description={`${org.name} · ${range.label} (${range.from} → ${range.to}). All figures are live data from your workspace.`} />
      <Flash sp={sp} />
      <nav aria-label="Date range" className="mb-4 flex flex-wrap gap-2">
        {RANGE_PRESETS.filter((p) => p !== "custom").map((p) => (
          <Link key={p} href={`/app?range=${p}`} className={`btn btn-sm ${p === preset ? "btn-primary" : ""}`} aria-current={p === preset ? "true" : undefined}>{LABELS[p]}</Link>
        ))}
        <form className="flex items-center gap-1" action="/app">
          <input type="hidden" name="range" value="custom" />
          <label className="sr-only" htmlFor="from">From</label><input id="from" name="from" type="date" defaultValue={range.from} className="input" style={{ minHeight: 32, width: 140 }} />
          <label className="sr-only" htmlFor="to">To</label><input id="to" name="to" type="date" defaultValue={range.to} className="input" style={{ minHeight: 32, width: 140 }} />
          <button className="btn btn-sm">Apply</button>
        </form>
      </nav>

      {empty && (
        <div className="mb-5">
          <Empty title="Your workspace is ready — and empty" text="Nothing here is demo data. Start with the basics; JAI can do most of this from a single sentence." action={<div className="flex flex-wrap justify-center gap-2"><Link className="btn btn-primary" href="/app/crm/contacts/new">Add a customer</Link><Link className="btn" href="/app/inventory/items/new">Add a product</Link><Link className="btn" href="/app/sales/invoices/new">Create an invoice</Link><Link className="btn" href="/app/jai">Ask JAI</Link></div>} />
        </div>
      )}

      <section className="jai-card mb-5" aria-label="JAI briefing">
        <div className="mb-1 flex items-center gap-2 font-bold"><span className="jai-orb" aria-hidden /> JAI briefing</div>
        <ul className="space-y-1 text-sm">{briefing.map((l) => <li key={l}>{l}</li>)}</ul>
      </section>

      <div className="grid-cards mb-5">
        <Stat label="Sales" value={fmt(m.sales.total)} hint={`${m.sales.n} invoice(s) · tax ${fmt(m.sales.tax)}`} />
        <Stat label="Collected" value={fmt(m.collectedMinor)} hint={`Cash flow after expenses: ${fmt(cash)}`} />
        <Stat label="Pending payments" value={fmt(m.pendingMinor)} hint={`${m.pendingCount} open invoice(s)`} />
        <Stat label="Overdue" value={fmt(m.overdueMinor)} hint={`${m.overdueCount} invoice(s)`} tone={m.overdueCount ? "danger" : undefined} />
        <Stat label="New leads" value={m.newLeads} hint={`Lead conversion (all time): ${m.leadConversionPct}%`} />
        <Stat label="Customers" value={m.contactCount} />
        <Stat label="Inventory value" value={fmt(m.inventoryValueMinor)} hint="Weighted-average cost" />
        <Stat label="Low stock" value={m.lowStock.length} tone={m.lowStock.length ? "danger" : undefined} hint="At or below reorder level" />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <section className="glass card lg:col-span-2" aria-labelledby="sales-h">
          <h2 id="sales-h" className="mb-2 font-bold">Sales by day</h2>
          <BarChart label="Sales by day" format={fmt} data={m.series.map((s) => ({ label: s.date, value: s.v }))} />
          <p className="muted mt-2 text-xs">Previous period ({m.prevRange.from} → {m.prevRange.to}): {fmt(m.prevSales.total)}</p>
        </section>
        <section className="glass card"><h2 className="mb-2 font-bold">Top customers</h2><HBars format={fmt} rows={m.topCustomers.map((c) => ({ label: c.name, value: c.v }))} /></section>
        <section className="glass card"><h2 className="mb-2 font-bold">Top products &amp; services</h2><HBars format={fmt} rows={m.topProducts.map((c) => ({ label: c.name, value: c.v }))} /></section>
        <section className="glass card">
          <h2 className="mb-2 font-bold">Low stock</h2>
          {m.lowStock.length === 0 ? <p className="muted text-sm">All items are above their reorder level.</p> : <ul className="space-y-1 text-sm">{m.lowStock.map((i) => <li key={i.id}><Link href={`/app/inventory/items/${i.id}`}>{i.name}</Link> — {i.qty} left (reorder at {i.level})</li>)}</ul>}
        </section>
        <section className="glass card">
          <h2 className="mb-2 font-bold">Upcoming tasks</h2>
          {m.upcoming.length === 0 ? <p className="muted text-sm">No open tasks.</p> : <ul className="space-y-1 text-sm">{m.upcoming.map((t) => <li key={t.id}>{t.title} <span className="muted">{t.dueOn ?? ""}</span></li>)}</ul>}
          <Link className="mt-2 inline-block text-sm" href="/app/crm/tasks">All tasks →</Link>
        </section>
        <section className="glass card lg:col-span-3">
          <h2 className="mb-2 font-bold">Recent activity</h2>
          {m.recent.length === 0 ? <p className="muted text-sm">Activity appears here as you work.</p> : <ul className="space-y-1 text-sm">{m.recent.map((a) => <li key={a.id}><span className="badge mr-2">{a.action}</span><span className="muted">{a.createdAt.toISOString().slice(0, 16).replace("T", " ")} UTC</span></li>)}</ul>}
        </section>
      </div>
    </>
  );
}
