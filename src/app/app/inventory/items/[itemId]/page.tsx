import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { adjustStockAction } from "@/app/actions/app";
import { SubmitButton } from "@/components/submit-button";
import { Field, Flash, PageHeader, Stat, type SP } from "@/components/ui";
import { formatMoney, formatRateBp } from "@/lib/money";
import { requireContext } from "@/server/auth/context";
import { listMovements } from "@/server/domain/inventory";
import { getItem } from "@/server/domain/queries";
import { can } from "@/server/permissions/matrix";

export const metadata: Metadata = { title: "Item" };

export default async function ItemPage({ params, searchParams }: { params: Promise<{ itemId: string }>; searchParams: Promise<SP> }) {
  const [{ itemId }, sp] = await Promise.all([params, searchParams]);
  const ctx = await requireContext("inventory.read");
  if (!/^[0-9a-f-]{36}$/i.test(itemId)) notFound();
  const item = await getItem(ctx.org.id, itemId);
  if (!item) notFound();
  const moves = await listMovements(ctx.org.id, itemId, 50);
  const fmt = (n: number) => formatMoney(n, ctx.org.currency);
  return (
    <>
      <PageHeader title={item.name} description={`SKU ${item.sku} · HSN ${item.hsn ?? "—"} · GST ${formatRateBp(item.gstRateBp)}`} crumbs={[{ label: "Items", href: "/app/inventory/items" }, { label: item.sku }]} />
      <Flash sp={sp} />
      <div className="grid-cards mb-4">
        <Stat label="In stock" value={`${item.stockQty} ${item.unit}`} tone={item.reorderLevel > 0 && item.stockQty <= item.reorderLevel ? "danger" : undefined} hint={`Reorder at ${item.reorderLevel}`} />
        <Stat label="Selling price" value={fmt(item.priceMinor)} /><Stat label="Average cost" value={fmt(item.costMinor)} hint="Weighted average" /><Stat label="Stock value" value={fmt(Math.max(0, item.stockQty) * item.costMinor)} />
      </div>
      {can(ctx.role, "inventory.write") && (
        <form action={adjustStockAction} className="glass card mb-4 grid gap-3 md:grid-cols-5 md:items-end">
          <input type="hidden" name="itemId" value={item.id} />
          <Field label="Reason" name="reason"><select id="reason" name="reason" className="input"><option value="purchase">Purchase / receipt</option><option value="adjustment">Adjustment (count, damage)</option></select></Field>
          <Field label="Quantity (+/−)" name="qty"><input id="qty" name="qty" inputMode="numeric" required className="input" placeholder="e.g. 50 or -3" /></Field>
          <Field label="Unit cost (₹) for receipts" name="unitCost"><input id="unitCost" name="unitCost" inputMode="decimal" className="input" /></Field>
          <Field label="Note" name="note"><input id="note" name="note" className="input" maxLength={200} /></Field>
          <SubmitButton pendingText="Saving…">Record movement</SubmitButton>
        </form>
      )}
      <section className="glass card"><h2 className="mb-2 font-bold">Stock ledger</h2>
        {moves.length === 0 ? <p className="muted text-sm">No movements yet.</p> : <div className="table-wrap"><table className="table"><thead><tr><th>When (UTC)</th><th>Reason</th><th className="num">Change</th><th>Note</th></tr></thead><tbody>{moves.map(({ m }) => <tr key={m.id}><td>{m.createdAt.toISOString().slice(0, 16).replace("T", " ")}</td><td>{m.reason}</td><td className="num">{m.qtyDelta > 0 ? `+${m.qtyDelta}` : m.qtyDelta}</td><td>{m.note ?? ""}</td></tr>)}</tbody></table></div>}
      </section>
    </>
  );
}
