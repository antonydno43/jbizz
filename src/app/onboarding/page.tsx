import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createOrganizationAction } from "@/app/actions/app";
import { SubmitButton } from "@/components/submit-button";
import { Field, Flash, Logo, type SP } from "@/components/ui";
import { getContext } from "@/server/auth/context";
import { STATE_CODES } from "@/lib/india";

export const metadata: Metadata = { title: "Set up your business" };
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export default async function Onboarding({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const s = await getContext();
  if (!s) redirect("/sign-in");
  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center px-5 py-10">
      <div className="mb-6 flex justify-center"><Logo size={40} /></div>
      <div className="glass card">
        <h1 className="page-title">Set up your business</h1>
        <p className="muted mb-4 mt-1 text-sm">Hi {s.user.name}! This takes a minute. You can change everything later in Settings. We start with a clean workspace — no demo data.</p>
        <Flash sp={sp} />
        <form action={createOrganizationAction} className="grid gap-4">
          <Field label="Business name" name="name"><input id="name" name="name" required className="input" maxLength={120} /></Field>
          <Field label="GSTIN (optional)" name="gstin" hint="15 characters. We validate the format and checksum, and use it to detect your state."><input id="gstin" name="gstin" className="input" maxLength={15} style={{ textTransform: "uppercase" }} /></Field>
          <Field label="State / UT of supply" name="stateCode" hint="Used to decide CGST+SGST (same state) or IGST (other state).">
            <select id="stateCode" name="stateCode" defaultValue="27" className="input">
              {Object.entries(STATE_CODES).map(([c, n]) => <option key={c} value={c}>{c} — {n}</option>)}
            </select>
          </Field>
          <Field label="Address (optional)" name="address"><textarea id="address" name="address" className="input" maxLength={300} /></Field>
          <Field label="Financial year starts in" name="fyStartMonth">
            <select id="fyStartMonth" name="fyStartMonth" defaultValue="4" className="input">
              {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
            </select>
          </Field>
          <SubmitButton pendingText="Creating workspace…">Create workspace</SubmitButton>
        </form>
      </div>
    </main>
  );
}
