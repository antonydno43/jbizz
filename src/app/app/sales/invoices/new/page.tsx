import type { Metadata } from "next";
import Link from "next/link";
import { createInvoiceAction } from "@/app/actions/app";
import { SubmitButton } from "@/components/submit-button";
import { Field, Flash, PageHeader, one, type SP } from "@/components/ui";
import { GST_RATES_BP, STATE_CODES } from "@/lib/india";
import { addDays, todayInTz } from "@/lib/dates";
import { formatRateBp } from "@/lib/money";
import { requireContext } from "@/server/auth/context";
import { allItems, listAllContacts } from "@/server/domain/queries";

export const metadata: Metadata = { title: "New invoice" };

export default async function NewInvoice({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const ctx = await requireContext("sales.write");
  const [contacts, items] = await Promise.all([listAllContacts(ctx.org.id), allItems(ctx.org.id)]);
  const today = todayInTz(ctx.org.timezone);
  const preset = one(sp.contact);
  return (
    <>
      <PageHeader title="New invoice" description="Tax is calculated by the GST engine from the customer's state. The invoice number is assigned when you save." crumbs={[{ label: "Invoices", href: "/app/sales/invoices" }, { label: "New" }]} />
      <Flash sp={sp} />
      {contacts.length === 0 ? (
        <div className="glass card"><p>You need a customer first.</p><Link className="btn btn-primary mt-3" href="/app/crm/contacts/new">Add a customer</Link></div>
      ) : (
        <form action={createInvoiceAction} className="glass card grid gap-4">
          <div className="grid gap-4 md:grid-cols-4">
            <Field label="Customer" name="contactId"><select id="contactId" name="contactId" required defaultValue={preset} className="input"><option value="">Select…</option>{contacts.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
            <Field label="Issue date" name="issueDate"><input id="issueDate" name="issueDate" type="date" defaultValue={today} required className="input" /></Field>
            <Field label="Due date" name="dueDate"><input id="dueDate" name="dueDate" type="date" defaultValue={addDays(today, 30)} required className="input" /></Field>
            <Field label="Place of supply" name="placeOfSupply" hint="Blank = customer's state"><select id="placeOfSupply" name="placeOfSupply" className="input" defaultValue=""><option value="">Customer&apos;s state</option>{Object.entries(STATE_CODES).map(([c, n]) => <option key={c} value={c}>{c} — {n}</option>)}</select></Field>
          </div>
          <fieldset>
            <legend className="label">Line items (leave unused rows empty)</legend>
            <div className="table-wrap"><table className="table">
              <thead><tr><th>Product</th><th>Description</th><th>Qty</th><th>Unit price (₹)</th><th>Discount (₹)</th><th>GST</th></tr></thead>
              <tbody>
                {[0, 1, 2, 3, 4, 5].map((i) => (
                  <tr key={i}>
                    <td><label className="sr-only" htmlFor={`item_${i}`}>Product {i + 1}</label><select id={`item_${i}`} name={`item_${i}`} className="input" defaultValue=""><option value="">—</option>{items.map((it) => <option key={it.id} value={it.id}>{it.sku} — {it.name}</option>)}</select></td>
                    <td><label className="sr-only" htmlFor={`desc_${i}`}>Description {i + 1}</label><input id={`desc_${i}`} name={`desc_${i}`} className="input" maxLength={200} /></td>
                    <td><label className="sr-only" htmlFor={`qty_${i}`}>Quantity {i + 1}</label><input id={`qty_${i}`} name={`qty_${i}`} inputMode="numeric" defaultValue="1" className="input" style={{ width: 80 }} /></td>
                    <td><label className="sr-only" htmlFor={`price_${i}`}>Price {i + 1}</label><input id={`price_${i}`} name={`price_${i}`} inputMode="decimal" className="input" style={{ width: 120 }} placeholder="from product" /></td>
                    <td><label className="sr-only" htmlFor={`disc_${i}`}>Discount {i + 1}</label><input id={`disc_${i}`} name={`disc_${i}`} inputMode="decimal" className="input" style={{ width: 110 }} /></td>
                    <td><label className="sr-only" htmlFor={`gst_${i}`}>GST rate {i + 1}</label><select id={`gst_${i}`} name={`gst_${i}`} className="input" defaultValue=""><option value="">default ({formatRateBp(ctx.org.defaultGstBp)})</option>{GST_RATES_BP.map((r) => <option key={r} value={r}>{formatRateBp(r)}</option>)}</select></td>
                  </tr>
                ))}
              </tbody>
            </table></div>
          </fieldset>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="reverseCharge" /> Reverse charge applies (tax shown but not added to the payable total)</label>
          <Field label="Notes" name="notes"><textarea id="notes" name="notes" className="input" maxLength={1000} /></Field>
          <div><SubmitButton pendingText="Creating…">Create draft invoice</SubmitButton></div>
        </form>
      )}
    </>
  );
}
