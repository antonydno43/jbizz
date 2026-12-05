import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Flash, PageHeader, StatusBadge, type SP } from "@/components/ui";
import { formatMoney } from "@/lib/money";
import { requireContext } from "@/server/auth/context";
import { getContact } from "@/server/domain/queries";
import { can } from "@/server/permissions/matrix";

export const metadata: Metadata = { title: "Contact" };

export default async function ContactPage({ params, searchParams }: { params: Promise<{ contactId: string }>; searchParams: Promise<SP> }) {
  const [{ contactId }, sp] = await Promise.all([params, searchParams]);
  const ctx = await requireContext("crm.read");
  if (!/^[0-9a-f-]{36}$/i.test(contactId)) notFound();
  const data = await getContact(ctx.org.id, contactId);
  if (!data) notFound();
  const { contact: c, invoices } = data;
  const billed = invoices.filter((i) => i.status !== "void").reduce((a, i) => a + i.totalMinor, 0);
  const paid = invoices.reduce((a, i) => a + i.paidMinor, 0);
  return (
    <>
      <PageHeader title={c.name} description={c.companyName ?? undefined} crumbs={[{ label: "Contacts", href: "/app/crm/contacts" }, { label: c.name }]} actions={can(ctx.role, "sales.write") && <Link className="btn btn-primary" href={`/app/sales/invoices/new?contact=${c.id}`}>New invoice</Link>} />
      <Flash sp={sp} />
      <div className="grid gap-4 lg:grid-cols-3">
        <section className="glass card lg:col-span-2">
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div><dt className="muted">Email</dt><dd>{c.email ?? "—"}</dd></div><div><dt className="muted">Phone</dt><dd>{c.phone ?? "—"}</dd></div>
            <div><dt className="muted">GSTIN</dt><dd>{c.gstin ?? "—"}</dd></div><div><dt className="muted">State code</dt><dd>{c.stateCode ?? "—"}</dd></div>
          </dl>
          {c.notes && <p className="mt-3 whitespace-pre-wrap text-sm">{c.notes}</p>}
        </section>
        <section className="glass card"><div className="stat-label">Billed</div><div className="stat-value">{formatMoney(billed, ctx.org.currency)}</div><div className="muted text-sm">Paid {formatMoney(paid, ctx.org.currency)} · Outstanding {formatMoney(billed - paid, ctx.org.currency)}</div></section>
      </div>
      <section className="glass card mt-4">
        <h2 className="mb-2 font-bold">Invoices</h2>
        {invoices.length === 0 ? <p className="muted text-sm">No invoices yet.</p> : (
          <div className="table-wrap"><table className="table"><thead><tr><th>Number</th><th>Date</th><th>Status</th><th className="num">Total</th></tr></thead>
            <tbody>{invoices.map((i) => <tr key={i.id}><td><Link href={`/app/sales/invoices/${i.id}`}>{i.number}</Link></td><td>{i.issueDate}</td><td><StatusBadge status={i.status} /></td><td className="num">{formatMoney(i.totalMinor, ctx.org.currency)}</td></tr>)}</tbody></table></div>
        )}
      </section>
    </>
  );
}
