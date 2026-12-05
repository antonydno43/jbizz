import type { Metadata } from "next";
import Link from "next/link";
import { Empty, Flash, PageHeader, Pager, one, pageOf, type SP } from "@/components/ui";
import { formatMoney } from "@/lib/money";
import { requireContext } from "@/server/auth/context";
import { isLowStock } from "@/server/domain/inventory-math";
import { listItems } from "@/server/domain/queries";
import { can } from "@/server/permissions/matrix";

export const metadata: Metadata = { title: "Items" };

export default async function Items({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const ctx = await requireContext("inventory.read");
  const q = one(sp.q);
  const page = pageOf(sp);
  const { rows, hasMore } = await listItems(ctx.org.id, { q, page });
  return (
    <>
      <PageHeader title="Items" description="Products and services with SKU, HSN, GST rate and live stock." actions={can(ctx.role, "inventory.write") && <Link className="btn btn-primary" href="/app/inventory/items/new">New item</Link>} />
      <Flash sp={sp} />
      <form className="mb-4 flex gap-2" role="search"><label className="sr-only" htmlFor="q">Search items</label><input id="q" name="q" defaultValue={q} placeholder="Search SKU or name…" className="input" style={{ maxWidth: 300 }} /><button className="btn">Search</button></form>
      {rows.length === 0 ? <Empty title="No items" text="Add products to track stock and invoice faster." action={can(ctx.role, "inventory.write") ? <Link className="btn btn-primary" href="/app/inventory/items/new">Add item</Link> : undefined} /> : (
        <div className="glass table-wrap"><table className="table"><thead><tr><th>SKU</th><th>Name</th><th className="num">Price</th><th className="num">Avg cost</th><th className="num">In stock</th><th>Reorder at</th></tr></thead>
          <tbody>{rows.map((i) => <tr key={i.id}><td><Link href={`/app/inventory/items/${i.id}`}>{i.sku}</Link></td><td>{i.name}</td><td className="num">{formatMoney(i.priceMinor, ctx.org.currency)}</td><td className="num">{formatMoney(i.costMinor, ctx.org.currency)}</td><td className="num"><span className={`badge ${isLowStock(i.stockQty, i.reorderLevel) ? "badge-danger" : ""}`}>{i.stockQty} {i.unit}</span></td><td>{i.reorderLevel || "—"}</td></tr>)}</tbody></table></div>
      )}
      <Pager base="/app/inventory/items" page={page} hasMore={hasMore} params={{ q }} />
    </>
  );
}
