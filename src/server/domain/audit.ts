import { db } from "@/db";
import { auditLogs } from "@/db/schema";

export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
export type Executor = typeof db | Tx;
export type Actor = { orgId: string; userId: string };

/** Append-only audit trail. Never pass passwords, tokens or unnecessary personal data in metadata. */
export async function writeAudit(
  ex: Executor,
  e: { orgId: string | null; userId: string | null; action: string; entityType?: string; entityId?: string; metadata?: Record<string, unknown> },
): Promise<void> {
  await ex.insert(auditLogs).values({
    orgId: e.orgId,
    userId: e.userId,
    action: e.action,
    entityType: e.entityType ?? null,
    entityId: e.entityId ?? null,
    metadata: e.metadata ?? {},
  });
}
