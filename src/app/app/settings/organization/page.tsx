import type { Metadata } from "next";
import { updateOrganizationAction } from "@/app/actions/app";
import { SubmitButton } from "@/components/submit-button";
import { Field, Flash, PageHeader, type SP } from "@/components/ui";
import { GST_RATES_BP, STATE_CODES } from "@/lib/india";
import { formatRateBp } from "@/lib/money";
import { requireContext } from "@/server/auth/context";
import { can } from "@/server/permissions/matrix";

export const metadata: Metadata = { title: "Organization settings" };
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const ZONES = ["Asia/Kolkata", "Asia/Dubai", "Asia/Singapore", "Europe/London", "America/New_York", "UTC"];

export default async function OrgSettings({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const ctx = await requireContext();
  const o = ctx.org;
  const editable = can(ctx.role, "settings.manage");
  return (
    <>
      <PageHeader title="Organization settings" description="Business details, GST, financial year and inventory behaviour." />
      <Flash sp={sp} />
      {!editable && <p className="flash mb-4">Only owners and admins can change these settings.</p>}
      <form action={updateOrganizationAction} className="glass card grid max-w-3xl gap-4 md:grid-cols-2">
        <fieldset disabled={!editable} className="contents">
          <Field label="Business name" name="name"><input id="name" name="name" defaultValue={o.name} required className="input" /></Field>
          <Field label="GSTIN" name="gstin"><input id="gstin" name="gstin" defaultValue={o.gstin ?? ""} className="input" maxLength={15} style={{ textTransform: "uppercase" }} /></Field>
          <Field label="State / UT of supply" name="stateCode"><select id="stateCode" name="stateCode" defaultValue={o.stateCode} className="input">{Object.entries(STATE_CODES).map(([c, n]) => <option key={c} value={c}>{c} — {n}</option>)}</select></Field>
          <Field label="Invoice prefix" name="invoicePrefix" hint="Numbers look like PREFIX/2025-26/0001 and are gapless per financial year."><input id="invoicePrefix" name="invoicePrefix" defaultValue={o.invoicePrefix} className="input" maxLength={8} style={{ textTransform: "uppercase" }} /></Field>
          <Field label="Default GST rate" name="defaultGstBp"><select id="defaultGstBp" name="defaultGstBp" defaultValue={o.defaultGstBp} className="input">{GST_RATES_BP.map((r) => <option key={r} value={r}>{formatRateBp(r)}</option>)}</select></Field>
          <Field label="Financial year starts" name="fyStartMonth"><select id="fyStartMonth" name="fyStartMonth" defaultValue={o.fyStartMonth} className="input">{MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}</select></Field>
          <Field label="Timezone" name="timezone"><select id="timezone" name="timezone" defaultValue={o.timezone} className="input">{[...new Set([o.timezone, ...ZONES])].map((z) => <option key={z}>{z}</option>)}</select></Field>
          <div className="md:col-span-2"><Field label="Address" name="address"><textarea id="address" name="address" defaultValue={o.address ?? ""} className="input" maxLength={300} /></Field></div>
          <label className="flex items-center gap-2 text-sm md:col-span-2"><input type="checkbox" name="autoDeductStock" defaultChecked={o.autoDeductStock} /> Deduct stock automatically when an invoice is marked as sent</label>
          <label className="flex items-center gap-2 text-sm md:col-span-2"><input type="checkbox" name="allowNegativeStock" defaultChecked={o.allowNegativeStock} /> Allow negative stock (not recommended)</label>
          {editable && <div className="md:col-span-2"><SubmitButton pendingText="Saving…">Save settings</SubmitButton></div>}
        </fieldset>
      </form>
    </>
  );
}
