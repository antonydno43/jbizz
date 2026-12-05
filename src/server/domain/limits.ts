import { and, eq, gte, sql } from "drizzle-orm";
import { contacts, invoices, memberships, invitations } from "@/db/schema";
import { getPlan } from "@/config/plans";
import { DomainError } from "./errors";
import type { Executor } from "./audit";

/** Server-side plan enforcement (never UI-only). */
export async function assertWithinPlan(ex: Executor, org: { id: string; plan: string }, kind: "invoices" | "contacts" | "users"): Promise<void> {
  const plan = getPlan(org.plan);
  const count = (q: Promise<{ n: number }[]>) => q.then((r) => Number(r[0]?.n ?? 0));
  if (kind === "invoices" && plan.invoicesPerMonth !== null) {
    const monthStart = new Date();
    monthStart.setUTCDate(1);
    monthStart.setUTCHours(0, 0, 0, 0);
    const n = await count(ex.select({ n: sql<number>`count(*)` }).from(invoices).where(and(eq(invoices.orgId, org.id), gte(invoices.createdAt, monthStart))));
    if (n >= plan.invoicesPerMonth) throw new DomainError(`Your ${plan.name} plan allows ${plan.invoicesPerMonth} invoices per month. Upgrade to create more.`, "plan_limit");
  }
  if (kind === "contacts" && plan.contacts !== null) {
    const n = await count(ex.select({ n: sql<number>`count(*)` }).from(contacts).where(eq(contacts.orgId, org.id)));
    if (n >= plan.contacts) throw new DomainError(`Your ${plan.name} plan allows ${plan.contacts} contacts. Upgrade to add more.`, "plan_limit");
  }
  if (kind === "users" && plan.users !== null) {
    const members = await count(ex.select({ n: sql<number>`count(*)` }).from(memberships).where(eq(memberships.orgId, org.id)));
    const pending = await count(
      ex.select({ n: sql<number>`count(*)` }).from(invitations).where(and(eq(invitations.orgId, org.id), sql`${invitations.acceptedAt} is null and ${invitations.revokedAt} is null and ${invitations.expiresAt} > now()`)),
    );
    if (members + pending >= plan.users) throw new DomainError(`Your ${plan.name} plan allows ${plan.users} user(s). Upgrade to add more.`, "plan_limit");
  }
}
