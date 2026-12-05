import type { Metadata } from "next";
import { eq, desc } from "drizzle-orm";
import { signOutEverywhereAction } from "@/app/actions/auth";
import { SubmitButton } from "@/components/submit-button";
import { PageHeader } from "@/components/ui";
import { db } from "@/db";
import { sessions } from "@/db/schema";
import { requireContext } from "@/server/auth/context";

export const metadata: Metadata = { title: "Profile & security" };

export default async function Profile() {
  const ctx = await requireContext();
  const list = await db.select().from(sessions).where(eq(sessions.userId, ctx.user.id)).orderBy(desc(sessions.createdAt)).limit(20);
  return (
    <>
      <PageHeader title="Profile & security" description="Your account and active sessions." />
      <section className="glass card mb-4"><dl className="grid gap-3 text-sm sm:grid-cols-3"><div><dt className="muted">Name</dt><dd>{ctx.user.name}</dd></div><div><dt className="muted">Email</dt><dd>{ctx.user.email}</dd></div><div><dt className="muted">Role in {ctx.org.name}</dt><dd>{ctx.role}</dd></div></dl></section>
      <section className="glass card">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h2 className="font-bold">Active sessions</h2><form action={signOutEverywhereAction}><SubmitButton className="btn btn-danger" confirm="Sign out of every device, including this one?">Sign out everywhere</SubmitButton></form></div>
        <div className="table-wrap"><table className="table"><thead><tr><th>Device</th><th>Started (UTC)</th><th>Expires (UTC)</th><th /></tr></thead>
          <tbody>{list.map((s) => <tr key={s.id}><td className="text-xs">{s.userAgent ?? "Unknown device"}</td><td>{s.createdAt.toISOString().slice(0, 16).replace("T", " ")}</td><td>{s.expiresAt.toISOString().slice(0, 10)}</td><td>{s.id === ctx.user.sessionId && <span className="badge badge-ok">this device</span>}</td></tr>)}</tbody></table></div>
        <p className="muted mt-3 text-xs">Two-factor authentication, recovery codes and new-device alerts are planned and not yet available.</p>
      </section>
    </>
  );
}
