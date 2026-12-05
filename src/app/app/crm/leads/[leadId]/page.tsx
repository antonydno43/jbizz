import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { convertLeadAction, createTaskAction, moveLeadAction } from "@/app/actions/app";
import { SubmitButton } from "@/components/submit-button";
import { Flash, PageHeader, StatusBadge, type SP } from "@/components/ui";
import { suggestNextAction, scoreLead } from "@/engine/jai/insights";
import { LEAD_STAGES } from "@/db/schema";
import { formatMoney } from "@/lib/money";
import { daysBetween, todayInTz } from "@/lib/dates";
import { requireContext } from "@/server/auth/context";
import { getLead } from "@/server/domain/queries";
import { can } from "@/server/permissions/matrix";

export const metadata: Metadata = { title: "Lead" };

export default async function LeadPage({ params, searchParams }: { params: Promise<{ leadId: string }>; searchParams: Promise<SP> }) {
  const [{ leadId }, sp] = await Promise.all([params, searchParams]);
  const ctx = await requireContext("crm.read");
  if (!/^[0-9a-f-]{36}$/i.test(leadId)) notFound();
  const data = await getLead(ctx.org.id, leadId);
  if (!data) notFound();
  const { lead, tasks } = data;
  const days = Math.max(0, daysBetween(lead.updatedAt.toISOString().slice(0, 10), todayInTz(ctx.org.timezone)));
  const sc = scoreLead({ stage: lead.stage, valueMinor: lead.valueMinor, hasEmail: !!lead.email, hasPhone: !!lead.phone, source: lead.source, daysSinceActivity: days });
  const write = can(ctx.role, "crm.write");
  const closed = lead.stage === "converted" || lead.stage === "lost";
  return (
    <>
      <PageHeader title={lead.contactName} description={lead.title} crumbs={[{ label: "Leads", href: "/app/crm/leads" }, { label: lead.contactName }]} actions={<StatusBadge status={lead.stage} />} />
      <Flash sp={sp} />
      <div className="grid gap-4 lg:grid-cols-3">
        <section className="glass card lg:col-span-2">
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div><dt className="muted">Email</dt><dd>{lead.email ?? "—"}</dd></div>
            <div><dt className="muted">Phone</dt><dd>{lead.phone ?? "—"}</dd></div>
            <div><dt className="muted">Value</dt><dd>{formatMoney(lead.valueMinor, ctx.org.currency)}</dd></div>
            <div><dt className="muted">Source</dt><dd>{lead.source}</dd></div>
            <div><dt className="muted">Next follow-up</dt><dd>{lead.nextFollowUpOn ?? "—"}</dd></div>
            <div><dt className="muted">Last activity</dt><dd>{days} day(s) ago</dd></div>
          </dl>
          {lead.notes && <p className="mt-3 whitespace-pre-wrap text-sm">{lead.notes}</p>}
          {write && !closed && (
            <div className="mt-5 flex flex-wrap items-end gap-3">
              <form action={moveLeadAction} className="flex items-end gap-2">
                <input type="hidden" name="leadId" value={lead.id} />
                <div><label className="label" htmlFor="stage">Move to stage</label>
                  <select id="stage" name="stage" className="input" defaultValue={lead.stage}>{LEAD_STAGES.map((s) => <option key={s}>{s}</option>)}</select></div>
                <SubmitButton className="btn">Update</SubmitButton>
              </form>
              <form action={convertLeadAction}>
                <input type="hidden" name="leadId" value={lead.id} />
                <SubmitButton confirm="Convert this lead to a customer?">Convert to customer</SubmitButton>
              </form>
            </div>
          )}
        </section>
        <section className="jai-card">
          <div className="mb-1 flex items-center gap-2 font-bold"><span className="jai-orb" aria-hidden /> JAI lead insight</div>
          <p className="stat-value">{sc.score}<span className="muted text-sm font-normal"> / 100</span></p>
          <ul className="muted mt-1 list-disc pl-5 text-xs">{sc.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
          <p className="mt-3 text-sm"><strong>Suggested next action:</strong> {suggestNextAction(lead.stage, days)}</p>
        </section>
      </div>
      <section className="glass card mt-4">
        <h2 className="mb-2 font-bold">Follow-ups &amp; tasks</h2>
        {tasks.length === 0 ? <p className="muted text-sm">No tasks for this lead.</p> : <ul className="space-y-1 text-sm">{tasks.map((t) => <li key={t.id}>{t.done ? "✓ " : "○ "}{t.title} <span className="muted">{t.dueOn ?? ""}</span></li>)}</ul>}
        {write && (
          <form action={createTaskAction} className="mt-3 flex flex-wrap items-end gap-2">
            <input type="hidden" name="leadId" value={lead.id} />
            <input type="hidden" name="back" value={`/app/crm/leads/${lead.id}`} />
            <div><label className="label" htmlFor="title">Task</label><input id="title" name="title" required className="input" defaultValue={`Follow up with ${lead.contactName}`} /></div>
            <div><label className="label" htmlFor="dueOn">Due</label><input id="dueOn" name="dueOn" type="date" className="input" /></div>
            <SubmitButton className="btn">Add task</SubmitButton>
          </form>
        )}
      </section>
    </>
  );
}
