"use server";

import { and, eq, gt, sql } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/db";
import { loginEvents, users } from "@/db/schema";
import { endSession, revokeAllSessions, startSession, getSessionUser } from "@/server/auth/session";
import { DUMMY_HASH, hashPassword, isPasswordBreached, validatePasswordPolicy, verifyPassword } from "@/server/security/password";
import { writeAudit } from "@/server/domain/audit";

const GENERIC_SIGN_IN_ERROR = "Incorrect email or password.";
const WINDOW_MS = 15 * 60 * 1000;

async function clientIp(): Promise<string> {
  const h = await headers();
  return (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "unknown").trim().slice(0, 64);
}

/** Brute-force protection: too many failures per email or per IP inside the window blocks further attempts. */
async function isThrottled(email: string, ip: string): Promise<boolean> {
  const since = new Date(Date.now() - WINDOW_MS);
  const [byEmail] = await db.select({ n: sql<number>`count(*)`.mapWith(Number) }).from(loginEvents).where(and(eq(loginEvents.email, email), eq(loginEvents.success, false), gt(loginEvents.createdAt, since)));
  const [byIp] = await db.select({ n: sql<number>`count(*)`.mapWith(Number) }).from(loginEvents).where(and(eq(loginEvents.ip, ip), eq(loginEvents.success, false), gt(loginEvents.createdAt, since)));
  return byEmail.n >= 8 || byIp.n >= 25;
}

const back = (path: string, msg: string): never => redirect(`${path}?error=${encodeURIComponent(msg)}`);

const signUpSchema = z.object({
  name: z.string().trim().min(2, "Enter your name").max(80),
  email: z.string().trim().toLowerCase().email("Enter a valid email address").max(200),
  password: z.string().max(128),
});

export async function signUpAction(formData: FormData): Promise<void> {
  const parsed = signUpSchema.safeParse({ name: formData.get("name"), email: formData.get("email"), password: formData.get("password") });
  if (!parsed.success) return back("/sign-up", parsed.error.issues[0].message);
  const { name, email, password } = parsed.data;
  const ip = await clientIp();
  if (await isThrottled(email, ip)) return back("/sign-up", "Too many attempts. Please wait a few minutes and try again.");
  const policy = validatePasswordPolicy(password, email);
  if (policy) return back("/sign-up", policy);
  if (await isPasswordBreached(password)) return back("/sign-up", "That password appears in known data breaches. Please choose another.");

  const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
  if (existing) {
    await db.insert(loginEvents).values({ email, ip, kind: "sign_up", success: false });
    // Deliberately vague: never confirm whether an email is already registered.
    return back("/sign-up", "We couldn't create an account with those details. If you already have an account, sign in or reset your password.");
  }
  const [user] = await db.insert(users).values({ email, name, passwordHash: hashPassword(password) }).returning({ id: users.id });
  await db.insert(loginEvents).values({ email, ip, kind: "sign_up", success: true });
  await writeAudit(db, { orgId: null, userId: user.id, action: "auth.sign_up" });
  await startSession(user.id);
  redirect("/onboarding");
}

const signInSchema = z.object({ email: z.string().trim().toLowerCase().email(), password: z.string().min(1).max(128) });

function safeNext(next: FormDataEntryValue | null): string {
  const n = typeof next === "string" ? next : "";
  // Open-redirect protection: only same-site absolute paths are allowed.
  return n.startsWith("/") && !n.startsWith("//") && !n.includes("\\") ? n : "/app";
}

export async function signInAction(formData: FormData): Promise<void> {
  const next = safeNext(formData.get("next"));
  const parsed = signInSchema.safeParse({ email: formData.get("email"), password: formData.get("password") });
  if (!parsed.success) return back("/sign-in", GENERIC_SIGN_IN_ERROR);
  const { email, password } = parsed.data;
  const ip = await clientIp();
  if (await isThrottled(email, ip)) return back("/sign-in", "Too many attempts. Please wait a few minutes and try again.");
  const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
  const ok = verifyPassword(password, user?.passwordHash ?? DUMMY_HASH) && !!user; // constant work even for unknown emails
  await db.insert(loginEvents).values({ email, ip, kind: "sign_in", success: ok });
  if (!user || !ok) return back("/sign-in", GENERIC_SIGN_IN_ERROR);
  await writeAudit(db, { orgId: null, userId: user.id, action: "auth.sign_in" });
  await startSession(user.id);
  redirect(next);
}

export async function signOutAction(): Promise<void> {
  await endSession();
  redirect("/");
}

export async function signOutEverywhereAction(): Promise<void> {
  const user = await getSessionUser();
  if (user) {
    await revokeAllSessions(user.id);
    await writeAudit(db, { orgId: null, userId: user.id, action: "auth.sessions_revoked_all" });
  }
  await endSession();
  redirect("/sign-in?ok=Signed+out+of+all+devices");
}
