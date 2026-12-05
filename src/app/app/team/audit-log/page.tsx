import type { Metadata } from "next";
import { Empty, PageHeader, Pager, pageOf, type SP } from "@/components/ui";
import { requireContext } from "@/server/auth/context";
import { listAudit } from "@/server/domain/queries";

export const metadata: Metadata = { title: "Audit log" };

export default async function AuditLog({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const ctx = await requireContext("audit.read");
  const page = pageOf(sp);
  const { rows, hasMore } = await listAudit(ctx.org.id, page);
  return (
    <>
      <PageHeader title="Audit log" description="Append-only record of sensitive and financial actions in this organization." />
      {rows.length === 0 ? <Empty title="No activity yet" /> : (
        <div className="glass table-wrap"><table className="table"><thead><tr><th>When (UTC)</th><th>User</th><th>Action</th><th>Entity</th><th>Details</th></tr></thead>
          <tbody>{rows.map(({ a, user }) => <tr key={a.id}><td>{a.createdAt.toISOString().slice(0, 19).replace("T", " ")}</td><td>{user ?? "system"}</td><td><span className="badge">{a.action}</span></td><td>{a.entityType ?? ""}</td><td className="muted text-xs">{Object.keys(a.metadata).length ? JSON.stringify(a.metadata) : ""}</td></tr>)}</tbody></table></div>
      )}
      <Pager base="/app/team/audit-log" page={page} hasMore={hasMore} />
    </>
  );
}
