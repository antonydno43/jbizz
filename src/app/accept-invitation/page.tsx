import type { Metadata } from "next";
import Link from "next/link";
import { acceptInvitationAction } from "@/app/actions/app";
import { SubmitButton } from "@/components/submit-button";
import { Flash, Logo, one, type SP } from "@/components/ui";
import { getSessionUser } from "@/server/auth/session";

export const metadata: Metadata = { title: "Accept invitation", robots: { index: false } };

export default async function AcceptInvitation({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const token = one(sp.token) ?? "";
  const user = await getSessionUser();
  const next = encodeURIComponent(`/accept-invitation?token=${token}`);
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-5 py-10">
      <div className="mb-6 flex justify-center"><Logo size={40} /></div>
      <div className="glass card">
        <h1 className="page-title mb-2">Join a workspace</h1>
        <Flash sp={sp} />
        {!token ? (
          <p className="muted text-sm">This invitation link is incomplete.</p>
        ) : user ? (
          <form action={acceptInvitationAction} className="grid gap-3">
            <input type="hidden" name="token" value={token} />
            <p className="muted text-sm">Signed in as <strong>{user.email}</strong>. The invitation must have been sent to this email address.</p>
            <SubmitButton>Accept invitation</SubmitButton>
          </form>
        ) : (
          <div className="grid gap-2 text-sm">
            <p className="muted">Sign in or create an account with the email address that received the invitation.</p>
            <Link className="btn btn-primary" href={`/sign-in?next=${next}`}>Sign in</Link>
            <Link className="btn" href="/sign-up">Create account</Link>
          </div>
        )}
      </div>
    </main>
  );
}
