import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { signInAction } from "@/app/actions/auth";
import { SubmitButton } from "@/components/submit-button";
import { Field, Flash, Logo, one, type SP } from "@/components/ui";
import { getSessionUser } from "@/server/auth/session";

export const metadata: Metadata = { title: "Sign in" };

export default async function SignIn({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  if (await getSessionUser()) redirect("/app");
  const next = one(sp.next) ?? "";
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-5 py-10">
      <div className="mb-6 flex justify-center"><Logo size={40} /></div>
      <div className="glass card">
        <h1 className="page-title mb-4">Welcome back</h1>
        <Flash sp={sp} />
        <form action={signInAction} className="grid gap-4">
          <input type="hidden" name="next" value={next} />
          <Field label="Email" name="email"><input id="email" name="email" type="email" required autoComplete="email" className="input" /></Field>
          <Field label="Password" name="password"><input id="password" name="password" type="password" required autoComplete="current-password" className="input" /></Field>
          <SubmitButton pendingText="Signing in…">Sign in</SubmitButton>
        </form>
        <p className="muted mt-4 text-sm">New to JBizz? <Link href="/sign-up">Create an account</Link></p>
      </div>
    </main>
  );
}
