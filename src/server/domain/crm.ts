import { and, eq, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { contacts, leads, LEAD_STAGES, tasks, type LeadStage } from "@/db/schema";
import { scoreLead } from "@/engine/jai/insights";
import { DomainError } from "./errors";
import { writeAudit, type Actor } from "./audit";
import { assertWithinPlan } from "./limits";
import { organizations } from "@/db/schema";

export type ContactInput = { name: string; email?: string | null; phone?: string | null; companyName?: string | null; gstin?: string | null; stateCode?: string | null; notes?: string | null };

export async function createContact(actor: Actor, input: ContactInput): Promise<string> {
  return db.transaction(async (tx) => {
    const [org] = await tx.select().from(organizations).where(eq(organizations.id, actor.orgId));
    if (!org) throw new DomainError("Organization not found");
    await assertWithinPlan(tx, org, "contacts");
    const email = input.email?.trim().toLowerCase() || null;
    const phone = input.phone?.replace(/[^\d+]/g, "") || null;
    // Duplicate detection: same email or phone inside the same organization.
    const conds = [email ? eq(contacts.email, email) : undefined, phone ? eq(contacts.phone, phone) : undefined].filter((c) => c !== undefined);
    if (conds.length) {
      const [dup] = await tx.select({ name: contacts.name }).from(contacts).where(and(eq(contacts.orgId, actor.orgId), or(...conds))).limit(1);
      if (dup) throw new DomainError(`A contact with the same email or phone already exists (${dup.name}).`, "duplicate");
    }
    const [row] = await tx
      .insert(contacts)
      .values({ orgId: actor.orgId, name: input.name.trim(), email, phone, companyName: input.companyName || null, gstin: input.gstin?.toUpperCase() || null, stateCode: input.stateCode || null, notes: input.notes || null })
      .returning({ id: contacts.id });
    await writeAudit(tx, { orgId: actor.orgId, userId: actor.userId, action: "contact.created", entityType: "contact", entityId: row.id });
    return row.id;
  });
}

export type LeadInput = { title: string; contactName: string; email?: string | null; phone?: string | null; source: string; valueMinor: number; nextFollowUpOn?: string | null; notes?: string | null };

export async function createLead(actor: Actor, input: LeadInput): Promise<string> {
  const { score } = scoreLead({ stage: "new", valueMinor: input.valueMinor, hasEmail: !!input.email, hasPhone: !!input.phone, source: input.source, daysSinceActivity: 0 });
  return db.transaction(async (tx) => {
    const [row] = await tx
      .insert(leads)
      .values({ orgId: actor.orgId, title: input.title.trim(), contactName: input.contactName.trim(), email: input.email?.toLowerCase() || null, phone: input.phone || null, source: input.source, valueMinor: input.valueMinor, nextFollowUpOn: input.nextFollowUpOn || null, notes: input.notes || null, score })
      .returning({ id: leads.id });
    await writeAudit(tx, { orgId: actor.orgId, userId: actor.userId, action: "lead.created", entityType: "lead", entityId: row.id, metadata: { source: input.source } });
    return row.id;
  });
}

export async function moveLeadStage(actor: Actor, leadId: string, stage: string): Promise<void> {
  if (!(LEAD_STAGES as readonly string[]).includes(stage)) throw new DomainError("Unknown pipeline stage");
  await db.transaction(async (tx) => {
    const [lead] = await tx.select().from(leads).where(and(eq(leads.id, leadId), eq(leads.orgId, actor.orgId))).for("update");
    if (!lead) throw new DomainError("Lead not found");
    if (lead.stage === "converted" || lead.stage === "lost") throw new DomainError(`This lead is already ${lead.stage}`);
    const { score } = scoreLead({ stage, valueMinor: lead.valueMinor, hasEmail: !!lead.email, hasPhone: !!lead.phone, source: lead.source, daysSinceActivity: 0 });
    await tx.update(leads).set({ stage: stage as LeadStage, score, updatedAt: new Date() }).where(eq(leads.id, lead.id));
    await writeAudit(tx, { orgId: actor.orgId, userId: actor.userId, action: "lead.stage_changed", entityType: "lead", entityId: lead.id, metadata: { from: lead.stage, to: stage } });
  });
}

/** Converts a lead: links an existing contact (same email/phone) or creates a new one. */
export async function convertLead(actor: Actor, leadId: string): Promise<string> {
  return db.transaction(async (tx) => {
    const [lead] = await tx.select().from(leads).where(and(eq(leads.id, leadId), eq(leads.orgId, actor.orgId))).for("update");
    if (!lead) throw new DomainError("Lead not found");
    if (lead.stage === "converted") throw new DomainError("Lead is already converted");
    const conds = [lead.email ? eq(contacts.email, lead.email) : undefined, lead.phone ? eq(contacts.phone, lead.phone.replace(/[^\d+]/g, "")) : undefined].filter((c) => c !== undefined);
    let contactId: string | undefined;
    if (conds.length) {
      const [existing] = await tx.select({ id: contacts.id }).from(contacts).where(and(eq(contacts.orgId, actor.orgId), or(...conds))).limit(1);
      contactId = existing?.id;
    }
    if (!contactId) {
      const [org] = await tx.select().from(organizations).where(eq(organizations.id, actor.orgId));
      await assertWithinPlan(tx, org, "contacts");
      const [c] = await tx
        .insert(contacts)
        .values({ orgId: actor.orgId, name: lead.contactName, email: lead.email, phone: lead.phone?.replace(/[^\d+]/g, "") || null })
        .returning({ id: contacts.id });
      contactId = c.id;
    }
    await tx.update(leads).set({ stage: "converted", score: 100, contactId, updatedAt: new Date() }).where(eq(leads.id, lead.id));
    await writeAudit(tx, { orgId: actor.orgId, userId: actor.userId, action: "lead.converted", entityType: "lead", entityId: lead.id, metadata: { contactId } });
    return contactId;
  });
}

export async function createTask(actor: Actor, input: { title: string; dueOn?: string | null; leadId?: string | null; contactId?: string | null }): Promise<string> {
  return db.transaction(async (tx) => {
    if (input.leadId) {
      const [l] = await tx.select({ id: leads.id }).from(leads).where(and(eq(leads.id, input.leadId), eq(leads.orgId, actor.orgId)));
      if (!l) throw new DomainError("Lead not found");
    }
    if (input.contactId) {
      const [c] = await tx.select({ id: contacts.id }).from(contacts).where(and(eq(contacts.id, input.contactId), eq(contacts.orgId, actor.orgId)));
      if (!c) throw new DomainError("Contact not found");
    }
    const [row] = await tx
      .insert(tasks)
      .values({ orgId: actor.orgId, title: input.title.trim().slice(0, 200), dueOn: input.dueOn || null, leadId: input.leadId ?? null, contactId: input.contactId ?? null, createdBy: actor.userId })
      .returning({ id: tasks.id });
    await writeAudit(tx, { orgId: actor.orgId, userId: actor.userId, action: "task.created", entityType: "task", entityId: row.id });
    if (input.leadId && input.dueOn) {
      await tx.update(leads).set({ nextFollowUpOn: input.dueOn, updatedAt: new Date() }).where(and(eq(leads.id, input.leadId), eq(leads.orgId, actor.orgId)));
    }
    return row.id;
  });
}

export async function toggleTask(actor: Actor, taskId: string, done: boolean): Promise<void> {
  await db.update(tasks).set({ done }).where(and(eq(tasks.id, taskId), eq(tasks.orgId, actor.orgId)));
}

export async function countLeadsByStage(orgId: string) {
  return db.select({ stage: leads.stage, n: sql<number>`count(*)`.mapWith(Number), value: sql<number>`coalesce(sum(${leads.valueMinor}),0)`.mapWith(Number) }).from(leads).where(eq(leads.orgId, orgId)).groupBy(leads.stage);
}
