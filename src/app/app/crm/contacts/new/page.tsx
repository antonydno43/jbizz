import type { Metadata } from "next";
import { createContactAction } from "@/app/actions/app";
import { SubmitButton } from "@/components/submit-button";
import { Field, Flash, PageHeader, type SP } from "@/components/ui";
import { STATE_CODES } from "@/lib/india";
import { requireContext } from "@/server/auth/context";

export const metadata: Metadata = { title: "New contact" };

export default async function NewContact({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const ctx = await requireContext("crm.write");
  return (
    <>
      <PageHeader title="New contact" crumbs={[{ label: "Contacts", href: "/app/crm/contacts" }, { label: "New" }]} />
      <Flash sp={sp} />
      <form action={createContactAction} className="glass card grid max-w-2xl gap-4 md:grid-cols-2">
        <Field label="Name" name="name"><input id="name" name="name" required className="input" maxLength={120} /></Field>
        <Field label="Company" name="companyName"><input id="companyName" name="companyName" className="input" maxLength={160} /></Field>
        <Field label="Email" name="email"><input id="email" name="email" type="email" className="input" /></Field>
        <Field label="Phone" name="phone"><input id="phone" name="phone" type="tel" className="input" /></Field>
        <Field label="GSTIN" name="gstin" hint="Optional. If provided it is validated and sets the place of supply."><input id="gstin" name="gstin" className="input" maxLength={15} style={{ textTransform: "uppercase" }} /></Field>
        <Field label="State / UT" name="stateCode" hint="Decides CGST+SGST vs IGST on invoices.">
          <select id="stateCode" name="stateCode" defaultValue={ctx.org.stateCode} className="input">{Object.entries(STATE_CODES).map(([c, n]) => <option key={c} value={c}>{c} — {n}</option>)}</select>
        </Field>
        <div className="md:col-span-2"><Field label="Notes" name="notes"><textarea id="notes" name="notes" className="input" maxLength={1000} /></Field></div>
        <div className="md:col-span-2"><SubmitButton pendingText="Saving…">Save contact</SubmitButton></div>
      </form>
    </>
  );
}
