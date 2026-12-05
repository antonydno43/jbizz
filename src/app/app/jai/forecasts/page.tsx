import type { Metadata } from "next";
import { BarChart } from "@/components/charts";
import { PageHeader, Stat } from "@/components/ui";
import { fillDaily, forecastDaily } from "@/engine/jai/insights";
import { addDays, todayInTz } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { requireContext } from "@/server/auth/context";
import { dailyCollections, receivablesAgeing } from "@/server/domain/reports";

export const metadata: Metadata = { title: "JAI forecasts" };

export default async function Forecasts() {
  const ctx = await requireContext("jai.use");
  const today = todayInTz(ctx.org.timezone);
  const from = addDays(today, -89);
  const [hist, ageing] = await Promise.all([dailyCollections(ctx.org.id, from, today), receivablesAgeing(ctx.org.id, today)]);
  const filled = fillDaily(hist.map((h) => ({ date: h.date, value: h.value })), from, today);
  const f = forecastDaily(filled, 30);
  const fmt = (n: number) => formatMoney(n, ctx.org.currency);
  const received = filled.reduce((a, p) => a + p.value, 0);
  const outstanding = ageing.reduce((a, r) => a + r.outstandingMinor, 0);
  return (
    <>
      <PageHeader title="Cash-flow forecast" description="JAI's estimate of collections for the next 30 days, from your last 90 days of recorded payments." />
      <div className="jai-card mb-4 text-sm"><strong>Estimate, not a fact.</strong> {f.disclaimer} Method: {f.method}. Confidence: {f.confidence}{received === 0 ? " — no payment history yet, so the forecast is zero." : ""}</div>
      <div className="grid-cards mb-4"><Stat label="Collected, last 90 days" value={fmt(received)} /><Stat label="Estimated next 30 days" value={fmt(f.total)} /><Stat label="Outstanding receivables" value={fmt(outstanding)} /></div>
      <section className="glass card mb-4"><h2 className="mb-2 font-bold">Forecast by day</h2><BarChart label="Forecast collections by day" format={fmt} data={f.points.map((p) => ({ label: p.date, value: p.value }))} /></section>
      <section className="glass card"><h2 className="mb-2 font-bold">History (last 90 days)</h2><BarChart label="Collections by day" format={fmt} data={filled.map((p) => ({ label: p.date, value: p.value }))} /></section>
    </>
  );
}
