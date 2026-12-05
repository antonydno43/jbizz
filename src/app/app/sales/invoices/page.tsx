import type { Metadata } from "next";
import Link from "next/link";
import { Empty, Flash, PageHeader, Pager, StatusBadge, one, pageOf, type SP } from "@/components/ui";
import { INVOICE_STATUSES } from "@/server/domain/invoice-status";
import { todayInTz } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { requireContext } from "@/server/auth/context";
import { refreshOverdue } from "@/server/domain/invoices";
import { listInvoices } from "@/server/domain/queries";
import { can } from "@/server/permissions/matrix";

export const metadata: Metadata = { title: "Invoices" };

export default async function Invoices({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const ctx = await requireContext("sales.read");
  await refreshOverdue(ctx.org.id, todayInTz(ctx.org.timezone));
  const q = one(sp.q);
  const status = one(sp.status);
  const page = pageOf(sp);
  const { rows, hasMore } = await listInvoices(ctx.org.id, { q, status, page });
  return (
    <>
      <PageHeader title="Invoices" description="GST-compliant invoices with gapless numbering per financial year." actions={can(ctx.role, "sales.write") && <Link className="btn btn-primary" href="/app/sales/invoices/new">New invoice</Link>} />
      <Flash sp={sp} />
      <form className="mb-4 flex flex-wrap gap-2" role="search">
        <label className="sr-only" htmlFor="q">Search invoices</label><input id="q" name="q" defaultValue={q} placeholder="Number or customer…" className="input" style={{ maxWidth: 260 }} />
        <label className="sr-only" htmlFor="status">Status</label>
        <select id="status" name="status" defaultValue={status ?? ""} className="input" style={{ maxWidth: 200 }}><option value="">All statuses</option>{INVOICE_STATUSES.map((s) => <option key={s} value={s}>{s.replace("_", " ")}</option>)}</select>
        <button className="btn">Filter</button>
        {can(ctx.role, "reports.read") && <a className="btn" href="/api/export/invoices">Export CSV</a>}
      </form>
      {rows.length === 0 ? <Empty title="No invoices" text="Create your first invoice, or ask JAI: “Create an invoice for Rajesh for 12,000”." action={can(ctx.role, "sales.write") ? <Link className="btn btn-primary" href="/app/sales/invoices/new">Create invoice</Link> : undefined} /> : (
        <div className="glass table-wrap"><table className="table"><thead><tr><th>Number</th><th>Customer</th><th>Issued</th><th>Due</th><th>Status</th><th className="num">Total</th><th className="num">Balance</th></tr></thead>
          <tbody>{rows.map(({ i, customer }) => <tr key={i.id}><td><Link href={`/app/sales/invoices/${i.id}`}>{i.number}</Link></td><td>{customer}</td><td>{i.issueDate}</td><td>{i.dueDate}</td><td><StatusBadge status={i.status} /></td><td className="num">{formatMoney(i.totalMinor, ctx.org.currency)}</td><td className="num">{formatMoney(i.totalMinor - i.paidMinor, ctx.org.currency)}</td></tr>)}</tbody></table></div>
      )}
      <Pager base="/app/sales/invoices" page={page} hasMore={hasMore} params={{ q, status }} />
    </>
  );
}
