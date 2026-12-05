import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/ui";
import { paymentDelayRisk, zScoreAnomalies } from "@/engine/jai/insights";
import { db } from "@/db";
import { expenses, leads } from "@/db/schema";
import { and, desc, eq, lt, notInArray } from "drizzle-orm";
import { addDays, todayInTz } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { requireContext } from "@/server/auth/context";
import { refreshOverdue } from "@/server/domain/invoices";
import { receivablesAgeing } from "@/server/domain/reports";

export const metadata: Metadata = { title: "JAI insights" };

export default async function Insights() {
  const ctx = await requireContext("jai.use");
  const today = todayInTz(ctx.org.timezone);
  await refreshOverdue(ctx.org.id, today);
  const fmt = (n: number) => formatMoney(n, ctx.org.currency);
  const cutoff = new Date(`${addDays(today, -14)}T00:00:00Z`);
  const [hot, inactive, ageing, exp] = await Promise.all([
    db.select().from(leads).where(and(eq(leads.orgId, ctx.org.id), notInArray(leads.stage, ["converted", "lost"]))).orderBy(desc(leads.score)).limit(5),
    db.select().from(leads).where(and(eq(leads.orgId, ctx.org.id), notInArray(leads.stage, ["converted", "lost"]), lt(leads.updatedAt, cutoff))).limit(5),
    receivablesAgeing(ctx.org.id, today),
    db.select().from(expenses).where(eq(expenses.orgId, ctx.org.id)).orderBy(desc(expenses.expenseDate)).limit(120),
  ]);
  const risky = ageing.filter((r) => r.daysOverdue > 0).map((r) => ({ ...r, risk: paymentDelayRisk({ daysOverdue: r.daysOverdue, outstandingMinor: r.outstandingMinor, historicalLateRate: 0 }) })).sort((a, b) => b.risk - a.risk).slice(0, 5);
  const idx = zScoreAnomalies(exp.map((e) => e.amountMinor), 2.5);
  return (
    <>
      <PageHeader title="Business insights" description="Deterministic analysis of your own data. Insights explain themselves and never change records." />
      <div className="grid gap-4 md:grid-cols-2">
        <section className="glass card"><h2 className="mb-2 font-bold">Hottest open leads</h2>{hot.length === 0 ? <p className="muted text-sm">No open leads.</p> : <ul className="space-y-1 text-sm">{hot.map((l) => <li key={l.id}><Link href={`/app/crm/leads/${l.id}`}>{l.contactName}</Link> — score {l.score} · {l.stage}</li>)}</ul>}</section>
        <section className="glass card"><h2 className="mb-2 font-bold">Inactive leads (14+ days)</h2>{inactive.length === 0 ? <p className="muted text-sm">None — good follow-through.</p> : <ul className="space-y-1 text-sm">{inactive.map((l) => <li key={l.id}><Link href={`/app/crm/leads/${l.id}`}>{l.contactName}</Link> — last touched {l.updatedAt.toISOString().slice(0, 10)}</li>)}</ul>}</section>
        <section className="glass card"><h2 className="mb-2 font-bold">Payment-delay risk (estimate)</h2>{risky.length === 0 ? <p className="muted text-sm">No overdue invoices.</p> : <ul className="space-y-1 text-sm">{risky.map((r) => <li key={r.id}><Link href={`/app/sales/invoices/${r.id}`}>{r.number}</Link> · {r.customer} · {fmt(r.outstandingMinor)} · {r.daysOverdue}d late · risk {Math.round(r.risk * 100)}%</li>)}</ul>}<p className="muted mt-2 text-xs">Based on age and amount only until enough payment history exists.</p></section>
        <section className="glass card"><h2 className="mb-2 font-bold">Unusual expenses</h2>{idx.length === 0 ? <p className="muted text-sm">No statistical outliers (z-score ≥ 2.5, needs 5+ expenses).</p> : <ul className="space-y-1 text-sm">{idx.map((i) => <li key={exp[i].id}>{exp[i].expenseDate} · {exp[i].category} · {fmt(exp[i].amountMinor)}</li>)}</ul>}</section>
      </div>
    </>
  );
}
