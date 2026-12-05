import type { Metadata } from "next";
import { createLeadAction } from "@/app/actions/app";
import { SubmitButton } from "@/components/submit-button";
import { Field, Flash, PageHeader, type SP } from "@/components/ui";
import { requireContext } from "@/server/auth/context";

export const metadata: Metadata = { title: "New lead" };

export default async function NewLead({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  await requireContext("crm.write");
  return (
    <>
      <PageHeader title="New lead" crumbs={[{ label: "Leads", href: "/app/crm/leads" }, { label: "New" }]} />
      <Flash sp={sp} />
      <form action={createLeadAction} className="glass card grid max-w-2xl gap-4 md:grid-cols-2">
        <Field label="Contact name" name="contactName"><input id="contactName" name="contactName" required className="input" maxLength={120} /></Field>
        <Field label="Title (optional)" name="title"><input id="title" name="title" className="input" maxLength={160} /></Field>
        <Field label="Email" name="email"><input id="email" name="email" type="email" className="input" /></Field>
        <Field label="Phone" name="phone"><input id="phone" name="phone" type="tel" className="input" /></Field>
        <Field label="Expected value (₹)" name="value"><input id="value" name="value" inputMode="decimal" className="input" placeholder="0.00" /></Field>
        <Field label="Source" name="source">
          <select id="source" name="source" className="input" defaultValue="manual">
            {["manual", "referral", "website", "whatsapp", "walk-in", "other"].map((s) => <option key={s}>{s}</option>)}
          </select>
        </Field>
        <Field label="Next follow-up" name="followUp"><input id="followUp" name="followUp" type="date" className="input" /></Field>
        <div className="md:col-span-2"><Field label="Notes" name="notes"><textarea id="notes" name="notes" className="input" maxLength={1000} /></Field></div>
        <div className="md:col-span-2"><SubmitButton pendingText="Saving…">Create lead</SubmitButton></div>
      </form>
    </>
  );
}
