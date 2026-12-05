import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Privacy policy" };

export default function Privacy() {
  return (
    <article className="mx-auto max-w-3xl px-5 py-12 text-sm leading-7">
      <PageHeader title="Privacy policy" description="Draft for legal review before commercial launch." />
      <div className="glass card space-y-3">
        <p><strong>What we store.</strong> Account details (name, email, password hash), the business records you enter (contacts, leads, invoices, stock) and an audit trail of actions.</p>
        <p><strong>JAI.</strong> JAI runs inside JBizz. Your commands and records are not sent to third-party AI services. Feedback you give JAI stays within your organization.</p>
        <p><strong>Your choices.</strong> You can request export or deletion of your data from your organization owner or by contacting us. Self-service export and deletion tools are planned (DPDP Act / GDPR readiness).</p>
        <p><strong>Cookies.</strong> We use strictly necessary cookies only: a session cookie, your selected organization and your theme preference (stored locally).</p>
        <p className="muted">This document is a template and must be reviewed by qualified counsel.</p>
      </div>
    </article>
  );
}
