import type { Metadata } from "next";
import Link from "next/link";
import { Empty, PageHeader } from "@/components/ui";
import { suggestReorder } from "@/engine/jai/insights";
import { addDays, todayInTz } from "@/lib/dates";
import { requireContext } from "@/server/auth/context";
import { allItems } from "@/server/domain/queries";
import { demandByItem } from "@/server/domain/reports";

export const metadata: Metadata = { title: "Reorder suggestions" };

export default async function Reorder() {
  const ctx = await requireContext("inventory.read");
  const today = todayInTz(ctx.org.timezone);
  const [items, demand] = await Promise.all([allItems(ctx.org.id), demandByItem(ctx.org.id, addDays(today, -60), today)]);
  const rows = items.flatMap((it) => {
    const avg = (demand.find((d) => d.itemId === it.id)?.qty ?? 0) / 60;
    const r = suggestReorder({ stockQty: it.stockQty, reorderLevel: it.reorderLevel, avgDailyDemand: avg, demandStdDev: Math.sqrt(avg), leadTimeDays: it.leadTimeDays });
    return r.shouldReorder ? [{ it, avg, r }] : [];
  });
  return (
    <>
      <PageHeader title="Reorder suggestions" description="Estimates from the last 60 days of invoiced demand. Safety stock = 1.65 × σ × √lead time (95% service level), with σ ≈ √mean daily demand." />
      {rows.length === 0 ? <Empty title="Nothing to reorder" text="Items appear here when stock falls to their reorder point." /> : (
        <div className="glass table-wrap"><table className="table"><thead><tr><th>Item</th><th className="num">On hand</th><th className="num">Daily demand</th><th className="num">Days left</th><th className="num">Reorder point</th><th className="num">Suggested qty</th></tr></thead>
          <tbody>{rows.map(({ it, avg, r }) => <tr key={it.id}><td><Link href={`/app/inventory/items/${it.id}`}>{it.sku}</Link> {it.name}</td><td className="num">{it.stockQty}</td><td className="num">{avg.toFixed(2)}</td><td className="num">{r.daysOfStockLeft ?? "—"}</td><td className="num">{r.reorderPoint}</td><td className="num"><strong>{r.suggestedQty}</strong></td></tr>)}</tbody></table></div>
      )}
      <p className="muted mt-3 text-xs">Purchase orders and suppliers are not part of this release; record received stock from the item page.</p>
    </>
  );
}
