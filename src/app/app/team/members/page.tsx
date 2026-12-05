import type { Metadata } from "next";
import { changeRoleAction, removeMemberAction } from "@/app/actions/app";
import { SubmitButton } from "@/components/submit-button";
import { Flash, PageHeader, type SP } from "@/components/ui";
import { requireContext } from "@/server/auth/context";
import { listMembers } from "@/server/domain/queries";
import { MATRIX, PERMISSIONS, ROLES, assignableRoles, can, type Role } from "@/server/permissions/matrix";

export const metadata: Metadata = { title: "Team members" };

export default async function Members({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const ctx = await requireContext("team.read");
  const members = await listMembers(ctx.org.id);
  const manage = can(ctx.role, "team.manage");
  const assignable = assignableRoles(ctx.role);
  return (
    <>
      <PageHeader title="Team members" description="Roles are enforced on the server for every action." />
      <Flash sp={sp} />
      <div className="glass table-wrap mb-6"><table className="table"><thead><tr><th>Name</th><th>Email</th><th>Role</th><th /></tr></thead>
        <tbody>{members.map(({ m, name, email }) => {
          const editable = manage && m.userId !== ctx.user.id && assignable.includes(m.role as Role);
          return (
            <tr key={m.id}><td>{name}{m.userId === ctx.user.id && <span className="badge ml-2">you</span>}</td><td>{email}</td>
              <td>{editable ? (
                <form action={changeRoleAction} className="flex gap-2"><input type="hidden" name="membershipId" value={m.id} /><label className="sr-only" htmlFor={`r-${m.id}`}>Role for {name}</label><select id={`r-${m.id}`} name="role" defaultValue={m.role} className="input" style={{ minHeight: 34 }}>{assignable.map((r) => <option key={r}>{r}</option>)}</select><SubmitButton className="btn btn-sm">Save</SubmitButton></form>
              ) : <span className="badge">{m.role}</span>}</td>
              <td>{editable && <form action={removeMemberAction}><input type="hidden" name="membershipId" value={m.id} /><SubmitButton className="btn btn-sm btn-danger" confirm={`Remove ${name} from this organization?`}>Remove</SubmitButton></form>}</td></tr>
          );
        })}</tbody></table></div>
      <section className="glass table-wrap"><h2 className="p-4 pb-0 font-bold">Permission matrix</h2><table className="table"><thead><tr><th>Permission</th>{ROLES.map((r) => <th key={r}>{r}</th>)}</tr></thead>
        <tbody>{PERMISSIONS.map((p) => <tr key={p}><td>{p}</td>{ROLES.map((r) => <td key={r}>{MATRIX[r].includes(p) ? "✓" : "—"}</td>)}</tr>)}</tbody></table></section>
    </>
  );
}
