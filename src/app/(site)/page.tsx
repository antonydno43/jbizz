import Link from "next/link";
import { PLANS } from "@/config/plans";
import { formatMoney } from "@/lib/money";

const MODULES: { name: string; text: string; live: boolean }[] = [
  { name: "CRM", text: "Leads, contacts, a customisable pipeline, tasks and follow-ups with explainable lead scoring.", live: true },
  { name: "GST invoicing", text: "CGST/SGST/IGST, HSN, round-off, reverse charge and gapless invoice numbers per financial year.", live: true },
  { name: "Payments tracking", text: "Partial payments, duplicate-reference protection and automatic status changes.", live: true },
  { name: "Inventory", text: "Append-only stock ledger, weighted-average valuation and no-negative-stock locking.", live: true },
  { name: "JAI intelligence", text: "A deterministic assistant that understands English, Hindi and Hinglish and asks before it acts.", live: true },
  { name: "Razorpay · WhatsApp · Email · Automation", text: "Planned integrations. They activate only when your own credentials are configured — nothing is simulated.", live: false },
];

const FAQ = [
  ["Is JAI a chatbot powered by an external AI?", "No. JAI is an original, deterministic engine that runs inside JBizz. It does not send your data to any third-party AI service, and it never acts without your confirmation."],
  ["Is my data separated from other businesses?", "Yes. Every record belongs to an organization, access is verified on the server for each request, and actions are written to an audit log."],
  ["Does JBizz support GST?", "Yes: CGST/SGST/IGST, place of supply, HSN/SAC, discounts, round-off, reverse charge, GSTIN validation and a GST summary."],
  ["Can I try it for free?", "Yes. The Free plan needs no card. Paid plan billing is not yet self-service in this release."],
];

export default function Landing() {
  return (
    <>
      <section className="mx-auto max-w-6xl px-5 pb-10 pt-16 text-center">
        <p className="badge badge-info mb-4">Powered by JAI — JBizz Artificial Intelligence</p>
        <h1 style={{ fontSize: "var(--jb-text-hero)", lineHeight: 1.05, fontWeight: 800, letterSpacing: "-0.03em" }}>
          One Intelligent Platform.
          <br />
          <span style={{ color: "var(--jb-primary)" }}>Complete Control of Your Business.</span>
        </h1>
        <p className="muted mx-auto mt-5 max-w-2xl text-lg">
          CRM, GST invoicing, payments and inventory in one secure workspace — with JAI, an assistant that understands “Create an invoice for Rajesh for 12,000” and “Kal Rajesh ko follow-up bhejna hai”.
        </p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <Link href="/sign-up" className="btn btn-primary" style={{ minHeight: 48, padding: "0 1.5rem" }}>Start free</Link>
          <Link href="/features" className="btn" style={{ minHeight: 48, padding: "0 1.5rem" }}>See features</Link>
        </div>
        <div className="glass mx-auto mt-12 max-w-3xl p-5 text-left" aria-label="JAI preview, matching the in-app command bar">
          <div className="mb-3 flex items-center gap-2 font-bold"><span className="jai-orb" aria-hidden /> JAI</div>
          <div className="input" style={{ minHeight: 56 }}>Create an invoice for Rajesh for 12,000</div>
          <div className="jai-card mt-3">
            <div className="flex items-center justify-between"><strong>Create invoice</strong><span className="badge">create invoice · 96% · en</span></div>
            <ul className="mt-2 space-y-1 text-sm">
              <li>Customer: Rajesh Kumar</li>
              <li>Amount (before GST): ₹12,000.00 · GST (CGST+SGST): ₹2,160.00</li>
              <li>Invoice total: ₹14,160.00 — created as a DRAFT with the next sequential number.</li>
            </ul>
            <div className="mt-3 flex gap-2"><span className="btn btn-primary btn-sm">Confirm &amp; run</span><span className="btn btn-sm">Cancel</span></div>
          </div>
          <p className="muted mt-2 text-xs">Illustration of the real JAI confirmation card. Figures are an example.</p>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-12" aria-labelledby="suite">
        <h2 id="suite" className="page-title mb-6 text-center">A complete business suite, built around one core</h2>
        <div className="grid-cards">
          {MODULES.map((m) => (
            <article key={m.name} className="glass card">
              <span className={`badge ${m.live ? "badge-ok" : ""}`}>{m.live ? "Available" : "Roadmap"}</span>
              <h3 className="mt-2 font-bold">{m.name}</h3>
              <p className="muted mt-1 text-sm">{m.text}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-12" aria-labelledby="jai">
        <div className="glass card grid gap-6 md:grid-cols-2">
          <div>
            <h2 id="jai" className="page-title">JAI works inside your rules</h2>
            <p className="muted mt-2">Every command goes through the same safe path: parse → classify → validate against your data → check your role → ask you to confirm → execute through the normal business services → write to the audit log.</p>
          </div>
          <ul className="space-y-2 text-sm">
            <li>✓ English, Hindi and Hinglish, with amounts like 12k, 25 thousand or “paanch hazaar”</li>
            <li>✓ Forecasts are labelled as estimates, never facts</li>
            <li>✓ No arbitrary SQL, no bypassing permissions, no cross-organization access</li>
            <li>✓ Feedback stays inside your organization</li>
          </ul>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-12" aria-labelledby="pricing">
        <h2 id="pricing" className="page-title mb-6 text-center">Simple pricing</h2>
        <div className="grid-cards">
          {Object.values(PLANS).map((p) => (
            <article key={p.id} className="glass card">
              <h3 className="font-bold">{p.name}</h3>
              <p className="stat-value">{p.priceMinorMonthly === 0 ? "Free" : `${formatMoney(p.priceMinorMonthly).replace(".00", "")}/mo`}</p>
              <ul className="muted mt-2 space-y-1 text-sm">
                <li>{p.users ?? "Unlimited"} user(s)</li>
                <li>{p.invoicesPerMonth ?? "Unlimited"} invoices / month</li>
                <li>{p.contacts ?? "Unlimited"} contacts</li>
              </ul>
            </article>
          ))}
        </div>
        <p className="muted mt-3 text-center text-xs">Plan limits are enforced on the server. Paid-plan checkout is not yet available in this release.</p>
      </section>

      <section className="mx-auto max-w-3xl px-5 py-12" aria-labelledby="faq">
        <h2 id="faq" className="page-title mb-4 text-center">Frequently asked questions</h2>
        {FAQ.map(([q, a]) => (
          <details key={q} className="glass mb-3 p-4">
            <summary className="cursor-pointer font-semibold">{q}</summary>
            <p className="muted mt-2 text-sm">{a}</p>
          </details>
        ))}
      </section>

      <section className="mx-auto max-w-4xl px-5 py-12 text-center">
        <div className="glass card">
          <h2 className="page-title">Run your business with clarity</h2>
          <p className="muted mt-2">Create your workspace in under a minute. No card required.</p>
          <Link href="/sign-up" className="btn btn-primary mt-4">Create your free account</Link>
        </div>
      </section>
    </>
  );
}
