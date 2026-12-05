import type { Metadata } from "next";
import Link from "next/link";
import { Empty, Flash, PageHeader, Pager, StatusBadge, one, pageOf, type SP } from "@/components/ui";
import { LEAD_STAGES } from "@/db/schema";
import { formatMoney } from "@/lib/money";
import { requireContext } from "@/server/auth/context";
import { listLeads } from "@/server/domain/queries";
import { can } from "@/server/permissions/matrix";

export const metadata: Metadata = { title: "Leads" };

export default async function Leads({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const ctx = await requireContext("crm.read");
  const q = one(sp.q);
  const stage = one(sp.stage);
  const page = pageOf(sp);
  const { rows, hasMore } = await listLeads(ctx.org.id, { q, stage, page });
  return (
    <>
      <PageHeader title="Leads" description="Track every opportunity from first contact to conversion. Scores are explainable and recalculated when the stage changes." actions={can(ctx.role, "crm.write") && <Link className="btn btn-primary" href="/app/crm/leads/new">New lead</Link>} />
      <Flash sp={sp} />
      <form className="mb-4 flex flex-wrap gap-2" role="search">
        <label className="sr-only" htmlFor="q">Search leads</label>
        <input id="q" name="q" defaultValue={q} placeholder="Search leads…" className="input" style={{ maxWidth: 280 }} />
        <label className="sr-only" htmlFor="stage">Stage</label>
        <select id="stage" name="stage" defaultValue={stage ?? ""} className="input" style={{ maxWidth: 200 }}>
          <option value="">All stages</option>
          {LEAD_STAGES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <button className="btn">Filter</button>
      </form>
      {rows.length === 0 ? (
        <Empty title="No leads yet" text="Add your first lead, or ask JAI: “Add a new lead Rajesh”." action={can(ctx.role, "crm.write") ? <Link className="btn btn-primary" href="/app/crm/leads/new">Add lead</Link> : undefined} />
      ) : (
        <div className="glass table-wrap">
          <table className="table">
            <thead><tr><th>Lead</th><th>Stage</th><th className="num">Score</th><th className="num">Value</th><th>Source</th><th>Follow-up</th></tr></thead>
            <tbody>
              {rows.map((l) => (
                <tr key={l.id}>
                  <td><Link href={`/app/crm/leads/${l.id}`}>{l.contactName}</Link><div className="muted text-xs">{l.title}</div></td>
                  <td><StatusBadge status={l.stage} /></td>
                  <td className="num">{l.score}</td>
                  <td className="num">{formatMoney(l.valueMinor, ctx.org.currency)}</td>
                  <td>{l.source}</td>
                  <td>{l.nextFollowUpOn ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pager base="/app/crm/leads" page={page} hasMore={hasMore} params={{ q, stage }} />
    </>
  );
}
