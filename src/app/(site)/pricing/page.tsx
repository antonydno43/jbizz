import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/ui";
import { PLANS } from "@/config/plans";
import { formatMoney } from "@/lib/money";

export const metadata: Metadata = { title: "Pricing", description: "JBizz plans: Free, Starter, Growth and Pro." };

export default function Pricing() {
  return (
    <div className="mx-auto max-w-5xl px-5 py-12">
      <PageHeader title="Pricing" description="Prices exclude GST. Limits below are enforced on the server." />
      <div className="grid-cards">
        {Object.values(PLANS).map((p) => (
          <section key={p.id} className="glass card">
            <h2 className="text-lg font-bold">{p.name}</h2>
            <p className="stat-value">{p.priceMinorMonthly === 0 ? "₹0" : formatMoney(p.priceMinorMonthly).replace(".00", "")}<span className="muted text-sm font-normal"> /month</span></p>
            <ul className="mt-3 space-y-1 text-sm">
              <li>{p.users ?? "Unlimited"} user(s)</li>
              <li>{p.invoicesPerMonth ?? "Unlimited"} invoices per month</li>
              <li>{p.contacts ?? "Unlimited"} contacts</li>
              <li>{p.advancedAutomation ? "Advanced automation (when released)" : "No advanced automation"}</li>
            </ul>
          </section>
        ))}
      </div>
      <p className="muted mt-6 text-sm">Self-service upgrades, the 14-day trial and Razorpay subscription billing are planned and not yet available. Everyone starts on Free.</p>
      <p className="mt-6"><Link href="/sign-up" className="btn btn-primary">Start free</Link></p>
    </div>
  );
}
