import type { Metadata } from "next";
import { Empty, PageHeader, Pager, StatusBadge, pageOf, type SP } from "@/components/ui";
import { requireContext } from "@/server/auth/context";
import { listCommandHistory } from "@/server/domain/queries";

export const metadata: Metadata = { title: "JAI command history" };

export default async function History({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const ctx = await requireContext("jai.use");
  const page = pageOf(sp);
  const { rows, hasMore } = await listCommandHistory(ctx.org.id, page);
  return (
    <>
      <PageHeader title="JAI command history" description="Every command, what JAI understood, and the outcome. Visible only inside your organization." />
      {rows.length === 0 ? <Empty title="No commands yet" text="Try the JAI command bar (Ctrl K)." /> : (
        <div className="glass table-wrap"><table className="table"><thead><tr><th>When (UTC)</th><th>User</th><th>Command</th><th>Intent</th><th className="num">Conf.</th><th>Status</th><th>Result</th></tr></thead>
          <tbody>{rows.map(({ h, user }) => <tr key={h.id}><td>{h.createdAt.toISOString().slice(0, 16).replace("T", " ")}</td><td>{user}</td><td style={{ maxWidth: 280 }}>{h.text}</td><td>{h.intent.replace(/_/g, " ")}</td><td className="num">{Math.round(h.confidence * 100)}%</td><td><StatusBadge status={h.status} /></td><td className="muted">{h.resultSummary ?? ""}</td></tr>)}</tbody></table></div>
      )}
      <Pager base="/app/jai/command-history" page={page} hasMore={hasMore} />
    </>
  );
}
