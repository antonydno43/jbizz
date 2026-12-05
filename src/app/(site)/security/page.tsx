import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Security", description: "How JBizz protects your business data." };

const ITEMS: [string, string][] = [
  ["Tenant isolation", "Every business record carries an organization id. The organization and your role are resolved on the server for every request, never trusted from the browser."],
  ["Authentication", "Passwords are hashed with scrypt, checked against known breaches using a privacy-preserving k-anonymity lookup, and sign-in attempts are throttled. Errors never reveal whether an email is registered."],
  ["Authorization", "One permission matrix covers six roles. Role changes follow strict rules: nobody can promote themselves and an organization always keeps an owner."],
  ["Safe AI", "JAI is deterministic and runs in-house. It cannot run SQL or code, cannot bypass permissions, and asks you to confirm any change."],
  ["Auditability", "Financial, stock, team and JAI actions are written to an append-only audit trail."],
  ["Transport & headers", "Strict Content-Security-Policy, HSTS, frame-ancestors none, nosniff, referrer and permissions policies."],
  ["Honest limits", "No system is unhackable. MFA, per-IP edge rate limiting, malware scanning and external penetration testing are on the hardening roadmap."],
];

export default function Security() {
  return (
    <div className="mx-auto max-w-4xl px-5 py-12">
      <PageHeader title="Security" description="Defence in depth, documented plainly." />
      <div className="grid gap-4">
        {ITEMS.map(([t, d]) => (
          <section key={t} className="glass card"><h2 className="font-bold">{t}</h2><p className="muted mt-1 text-sm">{d}</p></section>
        ))}
      </div>
    </div>
  );
}
