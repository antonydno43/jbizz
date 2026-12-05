import type { Metadata } from "next";
import { createTaskAction, toggleTaskAction } from "@/app/actions/app";
import { SubmitButton } from "@/components/submit-button";
import { Empty, Flash, PageHeader, type SP } from "@/components/ui";
import { todayInTz } from "@/lib/dates";
import { requireContext } from "@/server/auth/context";
import { listTasks } from "@/server/domain/queries";
import { can } from "@/server/permissions/matrix";

export const metadata: Metadata = { title: "Tasks" };

export default async function Tasks({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const ctx = await requireContext("crm.read");
  const rows = await listTasks(ctx.org.id);
  const write = can(ctx.role, "crm.write");
  const today = todayInTz(ctx.org.timezone);
  return (
    <>
      <PageHeader title="Tasks & follow-ups" description="Anything with a due date. JAI can create these from “Kal Rajesh ko follow-up bhejna hai”." />
      <Flash sp={sp} />
      {write && (
        <form action={createTaskAction} className="glass card mb-4 flex flex-wrap items-end gap-3">
          <input type="hidden" name="back" value="/app/crm/tasks" />
          <div className="min-w-60 flex-1"><label className="label" htmlFor="title">New task</label><input id="title" name="title" required className="input" maxLength={200} /></div>
          <div><label className="label" htmlFor="dueOn">Due</label><input id="dueOn" name="dueOn" type="date" className="input" /></div>
          <SubmitButton pendingText="Adding…">Add task</SubmitButton>
        </form>
      )}
      {rows.length === 0 ? <Empty title="No tasks" text="You're all caught up." /> : (
        <ul className="glass divide-y" style={{ borderColor: "var(--jb-border)" }}>
          {rows.map(({ t, lead, contact }) => (
            <li key={t.id} className="flex items-center gap-3 p-3 text-sm">
              {write ? (
                <form action={toggleTaskAction}><input type="hidden" name="taskId" value={t.id} /><input type="hidden" name="done" value={t.done ? "0" : "1"} /><button className="btn btn-sm" aria-label={t.done ? "Mark as not done" : "Mark as done"}>{t.done ? "✓" : "○"}</button></form>
              ) : <span>{t.done ? "✓" : "○"}</span>}
              <div className="flex-1" style={t.done ? { textDecoration: "line-through", opacity: 0.6 } : undefined}>{t.title}<div className="muted text-xs">{lead ?? contact ?? ""}</div></div>
              <span className={`badge ${!t.done && t.dueOn && t.dueOn < today ? "badge-danger" : ""}`}>{t.dueOn ?? "no date"}</span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
