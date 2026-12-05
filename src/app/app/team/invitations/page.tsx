import type { Metadata } from "next";
import { inviteMemberAction, revokeInvitationAction } from "@/app/actions/app";
import { SubmitButton } from "@/components/submit-button";
import { Field, Flash, PageHeader, StatusBadge, one, type SP } from "@/components/ui";
import { requireContext } from "@/server/auth/context";
import { listInvitations } from "@/server/domain/queries";
import { assignableRoles } from "@/server/permissions/matrix";

export const metadata: Metadata = { title: "Invitations" };

export default async function Invitations({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const ctx = await requireContext("team.manage");
  const invs = await listInvitations(ctx.org.id);
  const link = one(sp.link);
  const roles = assignableRoles(ctx.role).filter((r) => r !== "owner");
  const state = (i: (typeof invs)[number]) => (i.acceptedAt ? "accepted" : i.revokedAt ? "revoked" : i.expiresAt < new Date() ? "expired" : "pending");
  return (
    <>
      <PageHeader title="Invitations" description="Invitations are single-use, bound to one email address and expire after 7 days." />
      <Flash sp={{ ...sp, link: undefined }} />
      {link && link.startsWith("/accept-invitation?token=") && (
        <div className="jai-card mb-4 text-sm"><strong>Share this link with the invitee (shown once):</strong><code className="mt-2 block break-all">{link}</code><p className="muted mt-1">Email delivery requires a configured Resend integration, so copy the link and send it yourself. Prefix it with your app address.</p></div>
      )}
      <form action={inviteMemberAction} className="glass card mb-6 flex flex-wrap items-end gap-3">
        <div className="min-w-60 flex-1"><Field label="Email" name="email"><input id="email" name="email" type="email" required className="input" /></Field></div>
        <Field label="Role" name="role"><select id="role" name="role" className="input" defaultValue="staff">{roles.map((r) => <option key={r}>{r}</option>)}</select></Field>
        <SubmitButton pendingText="Creating…">Create invitation</SubmitButton>
      </form>
      <div className="glass table-wrap"><table className="table"><thead><tr><th>Email</th><th>Role</th><th>Status</th><th>Expires (UTC)</th><th /></tr></thead>
        <tbody>{invs.length === 0 ? <tr><td colSpan={5} className="muted">No invitations yet.</td></tr> : invs.map((i) => <tr key={i.id}><td>{i.email}</td><td>{i.role}</td><td><StatusBadge status={state(i)} /></td><td>{i.expiresAt.toISOString().slice(0, 16).replace("T", " ")}</td><td>{state(i) === "pending" && <form action={revokeInvitationAction}><input type="hidden" name="invitationId" value={i.id} /><SubmitButton className="btn btn-sm" confirm="Revoke this invitation?">Revoke</SubmitButton></form>}</td></tr>)}</tbody></table></div>
    </>
  );
}
