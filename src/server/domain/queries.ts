import { and, desc, eq, ilike, or, sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { auditLogs, contacts, engineCommandHistory, expenses, invitations, invoiceItems, invoices, items, leads, memberships, payments, tasks, users } from "@/db/schema";
import type { Role } from "@/server/permissions/matrix";
import { can } from "@/server/permissions/matrix";

export const PAGE = 25;
const like = (q: string) => `%${q.replace(/[\\%_]/g, "\\$&")}%`;
const pageArgs = (page: number) => ({ limit: PAGE + 1, offset: (Math.max(1, page) - 1) * PAGE });
const trim = <T>(rows: T[]) => ({ rows: rows.slice(0, PAGE), hasMore: rows.length > PAGE });

export async function listContacts(orgId: string, o: { q?: string; page: number }) {
  const where: SQL[] = [eq(contacts.orgId, orgId)];
  if (o.q) where.push(or(ilike(contacts.name, like(o.q)), ilike(contacts.email, like(o.q)), ilike(contacts.phone, like(o.q)), ilike(contacts.companyName, like(o.q))) as SQL);
  return trim(await db.select().from(contacts).where(and(...where)).orderBy(desc(contacts.createdAt)).limit(pageArgs(o.page).limit).offset(pageArgs(o.page).offset));
}

export async function getContact(orgId: string, id: string) {
  const [c] = await db.select().from(contacts).where(and(eq(contacts.orgId, orgId), eq(contacts.id, id))).limit(1);
  if (!c) return null;
  const inv = await db.select().from(invoices).where(and(eq(invoices.orgId, orgId), eq(invoices.contactId, id))).orderBy(desc(invoices.createdAt)).limit(20);
  return { contact: c, invoices: inv };
}

export async function listAllContacts(orgId: string) {
  return db.select({ id: contacts.id, name: contacts.name }).from(contacts).where(eq(contacts.orgId, orgId)).orderBy(contacts.name).limit(1000);
}

export async function listLeads(orgId: string, o: { q?: string; stage?: string; page: number }) {
  const where: SQL[] = [eq(leads.orgId, orgId)];
  if (o.q) where.push(or(ilike(leads.contactName, like(o.q)), ilike(leads.title, like(o.q))) as SQL);
  if (o.stage) where.push(eq(leads.stage, o.stage));
  return trim(await db.select().from(leads).where(and(...where)).orderBy(desc(leads.score), desc(leads.createdAt)).limit(pageArgs(o.page).limit).offset(pageArgs(o.page).offset));
}

export async function getLead(orgId: string, id: string) {
  const [l] = await db.select().from(leads).where(and(eq(leads.orgId, orgId), eq(leads.id, id))).limit(1);
  if (!l) return null;
  const t = await db.select().from(tasks).where(and(eq(tasks.orgId, orgId), eq(tasks.leadId, id))).orderBy(tasks.dueOn);
  return { lead: l, tasks: t };
}

export async function pipelineLeads(orgId: string) {
  return db.select().from(leads).where(eq(leads.orgId, orgId)).orderBy(desc(leads.score)).limit(300);
}

export async function listTasks(orgId: string) {
  return db
    .select({ t: tasks, lead: leads.contactName, contact: contacts.name })
    .from(tasks)
    .leftJoin(leads, eq(leads.id, tasks.leadId))
    .leftJoin(contacts, eq(contacts.id, tasks.contactId))
    .where(eq(tasks.orgId, orgId))
    .orderBy(tasks.done, tasks.dueOn)
    .limit(200);
}

export async function listInvoices(orgId: string, o: { q?: string; status?: string; page: number }) {
  const where: SQL[] = [eq(invoices.orgId, orgId)];
  if (o.status) where.push(eq(invoices.status, o.status));
  if (o.q) where.push(or(ilike(invoices.number, like(o.q)), ilike(contacts.name, like(o.q))) as SQL);
  return trim(
    await db.select({ i: invoices, customer: contacts.name }).from(invoices).innerJoin(contacts, eq(contacts.id, invoices.contactId)).where(and(...where)).orderBy(desc(invoices.createdAt)).limit(pageArgs(o.page).limit).offset(pageArgs(o.page).offset),
  );
}

export async function getInvoice(orgId: string, id: string) {
  const [row] = await db.select({ i: invoices, c: contacts }).from(invoices).innerJoin(contacts, eq(contacts.id, invoices.contactId)).where(and(eq(invoices.orgId, orgId), eq(invoices.id, id))).limit(1);
  if (!row) return null;
  const lines = await db.select().from(invoiceItems).where(and(eq(invoiceItems.orgId, orgId), eq(invoiceItems.invoiceId, id)));
  const pays = await db.select().from(payments).where(and(eq(payments.orgId, orgId), eq(payments.invoiceId, id))).orderBy(desc(payments.createdAt));
  return { invoice: row.i, customer: row.c, lines, payments: pays };
}

export async function listPayments(orgId: string, page: number) {
  return trim(
    await db.select({ p: payments, number: invoices.number, customer: contacts.name }).from(payments).innerJoin(invoices, eq(invoices.id, payments.invoiceId)).innerJoin(contacts, eq(contacts.id, invoices.contactId)).where(eq(payments.orgId, orgId)).orderBy(desc(payments.createdAt)).limit(pageArgs(page).limit).offset(pageArgs(page).offset),
  );
}

export async function listExpenses(orgId: string, page: number) {
  return trim(await db.select().from(expenses).where(eq(expenses.orgId, orgId)).orderBy(desc(expenses.expenseDate), desc(expenses.createdAt)).limit(pageArgs(page).limit).offset(pageArgs(page).offset));
}

export async function listItems(orgId: string, o: { q?: string; page: number }) {
  const where: SQL[] = [eq(items.orgId, orgId)];
  if (o.q) where.push(or(ilike(items.name, like(o.q)), ilike(items.sku, like(o.q))) as SQL);
  return trim(await db.select().from(items).where(and(...where)).orderBy(items.name).limit(pageArgs(o.page).limit).offset(pageArgs(o.page).offset));
}

export async function allItems(orgId: string) {
  return db.select().from(items).where(eq(items.orgId, orgId)).orderBy(items.name).limit(1000);
}

export async function getItem(orgId: string, id: string) {
  const [i] = await db.select().from(items).where(and(eq(items.orgId, orgId), eq(items.id, id))).limit(1);
  return i ?? null;
}

export async function listAudit(orgId: string, page: number) {
  return trim(
    await db.select({ a: auditLogs, user: users.name }).from(auditLogs).leftJoin(users, eq(users.id, auditLogs.userId)).where(eq(auditLogs.orgId, orgId)).orderBy(desc(auditLogs.createdAt)).limit(pageArgs(page).limit).offset(pageArgs(page).offset),
  );
}

export async function listMembers(orgId: string) {
  return db.select({ m: memberships, name: users.name, email: users.email }).from(memberships).innerJoin(users, eq(users.id, memberships.userId)).where(eq(memberships.orgId, orgId)).orderBy(memberships.createdAt);
}

export async function listInvitations(orgId: string) {
  return db.select().from(invitations).where(eq(invitations.orgId, orgId)).orderBy(desc(invitations.createdAt)).limit(50);
}

export async function listCommandHistory(orgId: string, page: number) {
  return trim(
    await db.select({ h: engineCommandHistory, user: users.name }).from(engineCommandHistory).innerJoin(users, eq(users.id, engineCommandHistory.userId)).where(eq(engineCommandHistory.orgId, orgId)).orderBy(desc(engineCommandHistory.createdAt)).limit(pageArgs(page).limit).offset(pageArgs(page).offset),
  );
}

export async function usageCounts(orgId: string) {
  const monthStart = new Date();
  monthStart.setUTCDate(1);
  monthStart.setUTCHours(0, 0, 0, 0);
  const n = sql<number>`count(*)`.mapWith(Number);
  const [[inv], [con], [mem]] = await Promise.all([
    db.select({ n }).from(invoices).where(and(eq(invoices.orgId, orgId), sql`${invoices.createdAt} >= ${monthStart}`)),
    db.select({ n }).from(contacts).where(eq(contacts.orgId, orgId)),
    db.select({ n }).from(memberships).where(eq(memberships.orgId, orgId)),
  ]);
  return { invoicesThisMonth: inv.n, contacts: con.n, members: mem.n };
}

/** Global search across records the role may read. Always org-scoped. */
export async function globalSearch(orgId: string, role: Role, q: string) {
  const p = like(q);
  const out: { type: string; label: string; sub: string; href: string }[] = [];
  if (can(role, "crm.read")) {
    for (const c of await db.select().from(contacts).where(and(eq(contacts.orgId, orgId), or(ilike(contacts.name, p), ilike(contacts.email, p), ilike(contacts.phone, p)))).limit(5)) out.push({ type: "Customer", label: c.name, sub: c.email ?? c.phone ?? "", href: `/app/crm/contacts/${c.id}` });
    for (const l of await db.select().from(leads).where(and(eq(leads.orgId, orgId), or(ilike(leads.contactName, p), ilike(leads.title, p)))).limit(5)) out.push({ type: "Lead", label: l.contactName, sub: l.stage, href: `/app/crm/leads/${l.id}` });
    for (const t of await db.select().from(tasks).where(and(eq(tasks.orgId, orgId), ilike(tasks.title, p))).limit(5)) out.push({ type: "Task", label: t.title, sub: t.dueOn ?? "", href: "/app/crm/tasks" });
  }
  if (can(role, "sales.read")) {
    for (const r of await db.select({ i: invoices, c: contacts.name }).from(invoices).innerJoin(contacts, eq(contacts.id, invoices.contactId)).where(and(eq(invoices.orgId, orgId), or(ilike(invoices.number, p), ilike(contacts.name, p)))).limit(5)) out.push({ type: "Invoice", label: r.i.number, sub: `${r.c} · ${r.i.status}`, href: `/app/sales/invoices/${r.i.id}` });
  }
  if (can(role, "inventory.read")) {
    for (const i of await db.select().from(items).where(and(eq(items.orgId, orgId), or(ilike(items.name, p), ilike(items.sku, p)))).limit(5)) out.push({ type: "Product", label: `${i.sku} — ${i.name}`, sub: `${i.stockQty} in stock`, href: `/app/inventory/items/${i.id}` });
  }
  return out;
}
