import type { Metadata } from "next";
import Link from "next/link";
import { Empty, PageHeader, Pager, pageOf, type SP } from "@/components/ui";
import { formatMoney } from "@/lib/money";
import { requireContext } from "@/server/auth/context";
import { listPayments } from "@/server/domain/queries";

export const metadata: Metadata = { title: "Payments" };

export default async function Payments({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const ctx = await requireContext("sales.read");
  const page = pageOf(sp);
  const { rows, hasMore } = await listPayments(ctx.org.id, page);
  return (
    <>
      <PageHeader title="Payments" description="Payments recorded against invoices. Each reference can be used only once (duplicate protection)." />
      {rows.length === 0 ? <Empty title="No payments yet" text="Record a payment from an invoice that has been sent." /> : (
        <div className="glass table-wrap"><table className="table"><thead><tr><th>Date</th><th>Invoice</th><th>Customer</th><th>Method</th><th>Reference</th><th className="num">Amount</th></tr></thead>
          <tbody>{rows.map(({ p, number, customer }) => <tr key={p.id}><td>{p.receivedOn}</td><td><Link href={`/app/sales/invoices/${p.invoiceId}`}>{number}</Link></td><td>{customer}</td><td>{p.method.replace("_", " ")}</td><td>{p.reference ?? "—"}</td><td className="num">{formatMoney(p.amountMinor, ctx.org.currency)}</td></tr>)}</tbody></table></div>
      )}
      <Pager base="/app/sales/payments" page={page} hasMore={hasMore} />
    </>
  );
}
