import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { signUpAction } from "@/app/actions/auth";
import { SubmitButton } from "@/components/submit-button";
import { Field, Flash, Logo, type SP } from "@/components/ui";
import { getSessionUser } from "@/server/auth/session";

export const metadata: Metadata = { title: "Create your account" };

export default async function SignUp({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  if (await getSessionUser()) redirect("/app");
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-5 py-10">
      <div className="mb-6 flex justify-center"><Logo size={40} /></div>
      <div className="glass card">
        <h1 className="page-title mb-4">Create your account</h1>
        <Flash sp={sp} />
        <form action={signUpAction} className="grid gap-4">
          <Field label="Your name" name="name"><input id="name" name="name" required autoComplete="name" className="input" maxLength={80} /></Field>
          <Field label="Work email" name="email"><input id="email" name="email" type="email" required autoComplete="email" className="input" /></Field>
          <Field label="Password" name="password" hint="At least 10 characters with upper-case, lower-case and a number. We check it against known breaches without sending the password anywhere.">
            <input id="password" name="password" type="password" required minLength={10} autoComplete="new-password" className="input" />
          </Field>
          <SubmitButton pendingText="Creating account…">Create account</SubmitButton>
        </form>
        <p className="muted mt-4 text-sm">Already registered? <Link href="/sign-in">Sign in</Link></p>
      </div>
    </main>
  );
}
