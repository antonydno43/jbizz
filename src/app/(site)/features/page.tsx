import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Features", description: "What JBizz can do today, and what is planned." };

const SECTIONS: { title: string; live: boolean; points: string[] }[] = [
  { title: "CRM", live: true, points: ["Leads with an 8-stage pipeline and explainable 0–100 scoring", "Contacts with duplicate detection, GSTIN and state", "Tasks and follow-ups; lead → customer conversion"] },
  { title: "Sales & GST invoicing", live: true, points: ["Per-line GST with CGST/SGST/IGST, HSN/SAC, discounts, round-off, reverse charge", "Gapless numbering per organization and financial year", "Status machine: draft → sent → partially paid → paid / overdue / void", "Payments with duplicate-reference protection; expenses with approvals"] },
  { title: "Inventory", live: true, points: ["Append-only stock ledger as the source of truth", "Weighted-average valuation; row-locked to prevent negative stock", "Reorder suggestions from demand and safety stock; optional auto-deduction on send"] },
  { title: "JAI", live: true, points: ["English, Hindi and Hinglish commands; amounts, dates and people understood", "Confirmation cards, role checks and audit entries for every action", "Briefings, revenue analysis, cash-flow forecast, overdue risk, reorder advice, message drafts"] },
  { title: "Team & security", live: true, points: ["Six roles with one permission matrix", "Invitations with expiry and revocation; audit log", "Session management, throttled sign-in, breached-password check"] },
  { title: "Razorpay payments, WhatsApp, Email, automation jobs, subscriptions billing, internal admin", live: false, points: ["Not implemented in this release. Each activates only with your own credentials and is never simulated."] },
];

export default function Features() {
  return (
    <div className="mx-auto max-w-5xl px-5 py-12">
      <PageHeader title="Features" description="An honest view of what is live and what is planned." />
      <div className="grid gap-4 md:grid-cols-2">
        {SECTIONS.map((s) => (
          <section key={s.title} className="glass card">
            <span className={`badge ${s.live ? "badge-ok" : ""}`}>{s.live ? "Available" : "Roadmap"}</span>
            <h2 className="mt-2 text-lg font-bold">{s.title}</h2>
            <ul className="muted mt-2 list-disc space-y-1 pl-5 text-sm">
              {s.points.map((p) => <li key={p}>{p}</li>)}
            </ul>
          </section>
        ))}
      </div>
      <p className="mt-8 text-center"><Link href="/sign-up" className="btn btn-primary">Start free</Link></p>
    </div>
  );
}
