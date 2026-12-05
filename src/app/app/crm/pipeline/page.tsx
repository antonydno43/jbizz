import type { Metadata } from "next";
import Link from "next/link";
import { moveLeadAction } from "@/app/actions/app";
import { Empty, Flash, PageHeader, type SP } from "@/components/ui";
import { LEAD_STAGES } from "@/db/schema";
import { formatMoney } from "@/lib/money";
import { requireContext } from "@/server/auth/context";
import { pipelineLeads } from "@/server/domain/queries";
import { can } from "@/server/permissions/matrix";

export const metadata: Metadata = { title: "Pipeline" };

export default async function Pipeline({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const ctx = await requireContext("crm.read");
  const all = await pipelineLeads(ctx.org.id);
  const write = can(ctx.role, "crm.write");
  return (
    <>
      <PageHeader title="Pipeline" description="New → Qualification → Contacted → Interested → Proposal → Negotiation → Converted or Lost." />
      <Flash sp={sp} />
      {all.length === 0 ? (
        <Empty title="Your pipeline is empty" text="Create a lead to see it here." action={<Link className="btn btn-primary" href="/app/crm/leads/new">New lead</Link>} />
      ) : (
        <div className="flex gap-3 overflow-x-auto pb-3">
          {LEAD_STAGES.map((stage) => {
            const col = all.filter((l) => l.stage === stage);
            const total = col.reduce((a, l) => a + l.valueMinor, 0);
            return (
              <section key={stage} className="glass w-64 shrink-0 p-3" aria-label={`${stage} stage`}>
                <h2 className="text-sm font-bold capitalize">{stage} <span className="badge ml-1">{col.length}</span></h2>
                <p className="muted mb-2 text-xs">{formatMoney(total, ctx.org.currency)}</p>
                <ul className="space-y-2">
                  {col.map((l) => (
                    <li key={l.id} className="rounded-lg p-2 text-sm" style={{ background: "var(--jb-surface-solid)", border: "1px solid var(--jb-border)" }}>
                      <Link href={`/app/crm/leads/${l.id}`} className="font-semibold">{l.contactName}</Link>
                      <div className="muted text-xs">Score {l.score} · {formatMoney(l.valueMinor, ctx.org.currency)}</div>
                      {write && stage !== "converted" && stage !== "lost" && (
                        <form action={moveLeadAction} className="mt-2 flex gap-1">
                          <input type="hidden" name="leadId" value={l.id} />
                          <input type="hidden" name="back" value="pipeline" />
                          <label className="sr-only" htmlFor={`s-${l.id}`}>Move {l.contactName}</label>
                          <select id={`s-${l.id}`} name="stage" defaultValue={l.stage} className="input" style={{ minHeight: 30, fontSize: 12 }}>{LEAD_STAGES.map((s) => <option key={s}>{s}</option>)}</select>
                          <button className="btn btn-sm">Move</button>
                        </form>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </>
  );
}
