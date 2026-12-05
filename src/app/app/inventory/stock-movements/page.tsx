import type { Metadata } from "next";
import Link from "next/link";
import { Empty, PageHeader } from "@/components/ui";
import { requireContext } from "@/server/auth/context";
import { listMovements } from "@/server/domain/inventory";

export const metadata: Metadata = { title: "Stock ledger" };

export default async function Movements() {
  const ctx = await requireContext("inventory.read");
  const rows = await listMovements(ctx.org.id, undefined, 200);
  return (
    <>
      <PageHeader title="Stock ledger" description="Append-only history of every stock change — the source of truth for quantities (latest 200)." />
      {rows.length === 0 ? <Empty title="No stock movements" text="Movements appear when you add opening stock, receive goods, adjust or send invoices (if auto-deduction is on)." /> : (
        <div className="glass table-wrap"><table className="table"><thead><tr><th>When (UTC)</th><th>Item</th><th>Reason</th><th className="num">Change</th><th>Note</th></tr></thead>
          <tbody>{rows.map(({ m, itemName, sku }) => <tr key={m.id}><td>{m.createdAt.toISOString().slice(0, 16).replace("T", " ")}</td><td><Link href={`/app/inventory/items/${m.itemId}`}>{sku}</Link> {itemName}</td><td>{m.reason}</td><td className="num">{m.qtyDelta > 0 ? `+${m.qtyDelta}` : m.qtyDelta}</td><td>{m.note ?? ""}</td></tr>)}</tbody></table></div>
      )}
    </>
  );
}
