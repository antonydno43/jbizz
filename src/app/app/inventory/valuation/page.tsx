import type { Metadata } from "next";
import { Empty, PageHeader, Stat } from "@/components/ui";
import { formatMoney } from "@/lib/money";
import { requireContext } from "@/server/auth/context";
import { allItems } from "@/server/domain/queries";

export const metadata: Metadata = { title: "Stock valuation" };

export default async function Valuation() {
  const ctx = await requireContext("inventory.read");
  const items = await allItems(ctx.org.id);
  const fmt = (n: number) => formatMoney(n, ctx.org.currency);
  const rows = items.map((i) => ({ i, value: Math.max(0, i.stockQty) * i.costMinor }));
  const total = rows.reduce((a, r) => a + r.value, 0);
  return (
    <>
      <PageHeader title="Stock valuation" description="Weighted-average cost × quantity on hand." />
      <div className="grid-cards mb-4"><Stat label="Total inventory value" value={fmt(total)} hint={`${items.length} item(s)`} /></div>
      {rows.length === 0 ? <Empty title="No items to value" /> : (
        <div className="glass table-wrap"><table className="table"><thead><tr><th>SKU</th><th>Item</th><th className="num">Qty</th><th className="num">Avg cost</th><th className="num">Value</th></tr></thead>
          <tbody>{rows.map(({ i, value }) => <tr key={i.id}><td>{i.sku}</td><td>{i.name}</td><td className="num">{i.stockQty}</td><td className="num">{fmt(i.costMinor)}</td><td className="num">{fmt(value)}</td></tr>)}</tbody></table></div>
      )}
    </>
  );
}
