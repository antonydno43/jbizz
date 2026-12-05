import type { Metadata } from "next";
import { PageHeader, Stat } from "@/components/ui";
import { PLANS, getPlan } from "@/config/plans";
import { formatMoney } from "@/lib/money";
import { requireContext } from "@/server/auth/context";
import { usageCounts } from "@/server/domain/queries";

export const metadata: Metadata = { title: "Plan & usage" };

export default async function Usage() {
  const ctx = await requireContext();
  const plan = getPlan(ctx.org.plan);
  const u = await usageCounts(ctx.org.id);
  const lim = (n: number | null) => (n === null ? "unlimited" : String(n));
  return (
    <>
      <PageHeader title="Plan & usage" description={`Current plan: ${plan.name}. Limits are enforced on the server.`} />
      <div className="grid-cards mb-6"><Stat label="Invoices this month" value={`${u.invoicesThisMonth} / ${lim(plan.invoicesPerMonth)}`} /><Stat label="Contacts" value={`${u.contacts} / ${lim(plan.contacts)}`} /><Stat label="Users" value={`${u.members} / ${lim(plan.users)}`} /></div>
      <section className="glass table-wrap"><table className="table"><thead><tr><th>Plan</th><th>Price / month</th><th>Users</th><th>Invoices / month</th><th>Contacts</th></tr></thead>
        <tbody>{Object.values(PLANS).map((p) => <tr key={p.id}><td>{p.name}{p.id === plan.id && <span className="badge badge-ok ml-2">current</span>}</td><td>{p.priceMinorMonthly ? formatMoney(p.priceMinorMonthly) : "Free"}</td><td>{lim(p.users)}</td><td>{lim(p.invoicesPerMonth)}</td><td>{lim(p.contacts)}</td></tr>)}</tbody></table></section>
      <p className="muted mt-3 text-sm">Self-service upgrades and Razorpay subscription billing are not yet available. Contact the JBizz team to change plans.</p>
    </>
  );
}
