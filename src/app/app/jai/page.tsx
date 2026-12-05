import type { Metadata } from "next";
import Link from "next/link";
import { JaiConsole } from "@/components/jai-console";
import { PageHeader, StatusBadge } from "@/components/ui";
import { requireContext } from "@/server/auth/context";
import { listCommandHistory } from "@/server/domain/queries";

export const metadata: Metadata = { title: "JAI workspace" };

export default async function JaiWorkspace() {
  const ctx = await requireContext("jai.use");
  const { rows } = await listCommandHistory(ctx.org.id, 1);
  const mine = rows.filter((r) => r.h.userId === ctx.user.id).slice(0, 6);
  return (
    <>
      <PageHeader title="JAI workspace" description="JBizz's intelligence layer. Speak naturally in English, Hindi or Hinglish. JAI shows what it understood, asks you to confirm any change, and records everything in the audit log." />
      <div className="grid gap-4 lg:grid-cols-3">
        <section className="glass card lg:col-span-2"><JaiConsole /></section>
        <aside className="grid content-start gap-4">
          <section className="glass card">
            <h2 className="mb-2 font-bold">Your recent commands</h2>
            {mine.length === 0 ? <p className="muted text-sm">Nothing yet.</p> : <ul className="space-y-2 text-sm">{mine.map(({ h }) => <li key={h.id}><div className="truncate">{h.text}</div><div className="muted flex gap-2 text-xs"><StatusBadge status={h.status} /> {h.intent.replace(/_/g, " ")}</div></li>)}</ul>}
            <Link className="mt-2 inline-block text-sm" href="/app/jai/command-history">Full history →</Link>
          </section>
          <section className="glass card text-sm">
            <h2 className="mb-2 font-bold">How JAI stays safe</h2>
            <ul className="muted list-disc space-y-1 pl-5">
              <li>Runs in-house, no external AI service</li>
              <li>Only reads data of your organization</li>
              <li>Respects your role&apos;s permissions</li>
              <li>Asks before creating or changing anything</li>
              <li>Forecasts are estimates, not facts</li>
            </ul>
          </section>
        </aside>
      </div>
    </>
  );
}
