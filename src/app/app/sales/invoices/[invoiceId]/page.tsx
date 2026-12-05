import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { recordPaymentAction, sendInvoiceAction, voidInvoiceAction } from "@/app/actions/app";
import { SubmitButton } from "@/components/submit-button";
import { Field, Flash, PageHeader, StatusBadge, type SP } from "@/components/ui";
import { todayInTz } from "@/lib/dates";
import { formatMoney, formatRateBp } from "@/lib/money";
import { requireContext } from "@/server/auth/context";
import { getInvoice } from "@/server/domain/queries";
import { OPEN_STATUSES, type InvoiceStatus } from "@/server/domain/invoice-status";
import { can } from "@/server/permissions/matrix";

export const metadata: Metadata = { title: "Invoice" };

export default async function InvoicePage({ params, searchParams }: { params: Promise<{ invoiceId: string }>; searchParams: Promise<SP> }) {
  const [{ invoiceId }, sp] = await Promise.all([params, searchParams]);
  const ctx = await requireContext("sales.read");
  if (!/^[0-9a-f-]{36}$/i.test(invoiceId)) notFound();
  const data = await getInvoice(ctx.org.id, invoiceId);
  if (!data) notFound();
  const { invoice: inv, customer, lines, payments } = data;
  const fmt = (n: number) => formatMoney(n, ctx.org.currency);
  const status = inv.status as InvoiceStatus;
  const open = OPEN_STATUSES.includes(status);
  const outstanding = inv.totalMinor - inv.paidMinor;
  const intra = inv.cgstMinor + inv.sgstMinor > 0 || inv.igstMinor === 0;
  return (
    <>
      <PageHeader title={inv.number} description={`${customer.name} · issued ${inv.issueDate} · due ${inv.dueDate}`} crumbs={[{ label: "Invoices", href: "/app/sales/invoices" }, { label: inv.number }]} actions={<StatusBadge status={inv.status} />} />
      <Flash sp={sp} />
      <div className="mb-4 flex flex-wrap gap-2">
        {can(ctx.role, "sales.write") && status === "draft" && <form action={sendInvoiceAction}><input type="hidden" name="invoiceId" value={inv.id} /><SubmitButton confirm="Mark this invoice as sent? Stock may be deducted according to your settings.">Mark as sent</SubmitButton></form>}
        {can(ctx.role, "sales.write") && ["draft", "sent", "overdue"].includes(status) && inv.paidMinor === 0 && <form action={voidInvoiceAction}><input type="hidden" name="invoiceId" value={inv.id} /><SubmitButton className="btn btn-danger" confirm="Void this invoice? This cannot be undone.">Void</SubmitButton></form>}
        <Link className="btn" href={`/app/crm/contacts/${customer.id}`}>Customer</Link>
      </div>
      <section className="glass card">
        <div className="table-wrap"><table className="table">
          <thead><tr><th>Description</th><th>HSN/SAC</th><th className="num">Qty</th><th className="num">Rate</th><th className="num">Discount</th><th className="num">Taxable</th><th className="num">GST</th><th className="num">Total</th></tr></thead>
          <tbody>{lines.map((l) => <tr key={l.id}><td>{l.description}</td><td>{l.hsn ?? "—"}</td><td className="num">{l.qty}</td><td className="num">{fmt(l.unitPriceMinor)}</td><td className="num">{fmt(l.discountMinor)}</td><td className="num">{fmt(l.taxableMinor)}</td><td className="num">{formatRateBp(l.gstRateBp)} · {fmt(l.cgstMinor + l.sgstMinor + l.igstMinor)}</td><td className="num">{fmt(l.totalMinor)}</td></tr>)}</tbody>
        </table></div>
        <dl className="ml-auto mt-4 grid max-w-sm grid-cols-2 gap-1 text-sm">
          <dt className="muted">Subtotal</dt><dd className="num">{fmt(inv.subtotalMinor)}</dd>
          <dt className="muted">Discount</dt><dd className="num">−{fmt(inv.discountMinor)}</dd>
          <dt className="muted">Taxable value</dt><dd className="num">{fmt(inv.taxableMinor)}</dd>
          {intra ? (<><dt className="muted">CGST</dt><dd className="num">{fmt(inv.cgstMinor)}</dd><dt className="muted">SGST</dt><dd className="num">{fmt(inv.sgstMinor)}</dd></>) : (<><dt className="muted">IGST</dt><dd className="num">{fmt(inv.igstMinor)}</dd></>)}
          <dt className="muted">Round-off</dt><dd className="num">{fmt(inv.roundOffMinor)}</dd>
          <dt className="font-bold">Total</dt><dd className="num font-bold">{fmt(inv.totalMinor)}</dd>
          <dt className="muted">Paid</dt><dd className="num">{fmt(inv.paidMinor)}</dd>
          <dt className="font-bold">Balance due</dt><dd className="num font-bold">{fmt(outstanding)}</dd>
        </dl>
        {inv.reverseCharge && <p className="muted mt-2 text-xs">Reverse charge applies: tax is payable by the recipient and is not included in the total.</p>}
        <p className="muted mt-2 text-xs">Place of supply: state code {inv.placeOfSupply}.</p>
      </section>

      <section className="glass card mt-4">
        <h2 className="mb-2 font-bold">Payments</h2>
        {payments.length === 0 ? <p className="muted text-sm">No payments recorded.</p> : <ul className="space-y-1 text-sm">{payments.map((p) => <li key={p.id}>{p.receivedOn} · {fmt(p.amountMinor)} · {p.method}{p.reference ? ` · ref ${p.reference}` : ""}</li>)}</ul>}
        {can(ctx.role, "payments.write") && open && (
          <form action={recordPaymentAction} className="mt-4 grid gap-3 md:grid-cols-5 md:items-end">
            <input type="hidden" name="invoiceId" value={inv.id} />
            <Field label="Amount (₹)" name="amount"><input id="amount" name="amount" inputMode="decimal" required className="input" defaultValue={(outstanding / 100).toFixed(2)} /></Field>
            <Field label="Method" name="method"><select id="method" name="method" className="input">{["upi", "bank_transfer", "cash", "card", "cheque", "other"].map((m) => <option key={m} value={m}>{m.replace("_", " ")}</option>)}</select></Field>
            <Field label="Reference" name="reference" hint="UTR / txn id (must be unique)"><input id="reference" name="reference" className="input" maxLength={80} /></Field>
            <Field label="Received on" name="receivedOn"><input id="receivedOn" name="receivedOn" type="date" required defaultValue={todayInTz(ctx.org.timezone)} className="input" /></Field>
            <SubmitButton pendingText="Recording…">Record payment</SubmitButton>
          </form>
        )}
        {status === "draft" && <p className="muted mt-3 text-xs">Mark the invoice as sent before recording payments. Online payment links (Razorpay) require configuration — see Settings → Integrations.</p>}
      </section>
    </>
  );
}
