import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { memberships, organizations } from "@/db/schema";
import { can, type Permission, type Role } from "@/server/permissions/matrix";
import { getSessionUser, ORG_COOKIE, type SessionUser } from "./session";

export type Org = typeof organizations.$inferSelect;
export type AppContext = {
  user: SessionUser;
  org: Org;
  role: Role;
  orgs: { id: string; name: string; role: Role }[];
};

/**
 * Resolves the trusted tenant context on the server. The org cookie is only a *preference*:
 * it is always verified against the user's membership rows, and the role is read from the database.
 */
export const getContext = cache(async (): Promise<{ user: SessionUser; ctx: AppContext | null } | null> => {
  const user = await getSessionUser();
  if (!user) return null;
  const rows = await db
    .select({ org: organizations, role: memberships.role })
    .from(memberships)
    .innerJoin(organizations, eq(organizations.id, memberships.orgId))
    .where(eq(memberships.userId, user.id))
    .orderBy(organizations.createdAt);
  if (rows.length === 0) return { user, ctx: null };
  const preferred = (await cookies()).get(ORG_COOKIE)?.value;
  const active = rows.find((r) => r.org.id === preferred) ?? rows[0];
  return {
    user,
    ctx: {
      user,
      org: active.org,
      role: active.role as Role,
      orgs: rows.map((r) => ({ id: r.org.id, name: r.org.name, role: r.role as Role })),
    },
  };
});

export async function requireUser(): Promise<SessionUser> {
  const s = await getContext();
  if (!s) redirect("/sign-in");
  return s.user;
}

/** Use at the top of every app page / action: authenticates, resolves tenant, authorizes. */
export async function requireContext(permission?: Permission): Promise<AppContext> {
  const s = await getContext();
  if (!s) redirect("/sign-in");
  if (!s.ctx) redirect("/onboarding");
  if (permission && !can(s.ctx.role, permission)) redirect("/app?error=You+do+not+have+permission+for+that+area");
  return s.ctx;
}

export function actorOf(ctx: AppContext) {
  return { orgId: ctx.org.id, userId: ctx.user.id, role: ctx.role };
}
