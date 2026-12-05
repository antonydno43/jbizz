import { and, asc, desc, eq, gte, inArray, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import { auditLogs, contacts, expenses, invoiceItems, invoices, items, leads, payments, tasks } from "@/db/schema";
import { addDays, daysBetween, previousRange, type DateRange } from "@/lib/dates";
import { OPEN_STATUSES } from "./invoice-status";

const SOLD = ["sent", "partially_paid", "paid", "overdue"] as const;
const sumOf = (col: Parameters<typeof sql>[1]) => sql<number>`coalesce(sum(${col}),0)`.mapWith(Number);
const countAll = () => sql<number>`count(*)`.mapWith(Number);

export async function salesTotals(orgId: string, r: DateRange) {
  const [row] = await db
    .select({ total: sumOf(invoices.totalMinor), tax: sumOf(sql`${invoices.cgstMinor} + ${invoices.sgstMinor} + ${invoices.igstMinor}`), n: countAll() })
    .from(invoices)
    .where(and(eq(invoices.orgId, orgId), inArray(invoices.status, [...SOLD]), gte(invoices.issueDate, r.from), lte(invoices.issueDate, r.to)));
  return row;
}

export async function dashboardMetrics(orgId: string, range: DateRange, today: string) {
  const prev = previousRange(range);
  const [sales, prevSales, collected, pending, overdue, newLeads, contactCount, invValue, lowStock, series, topCustomers, topProducts, recent, upcoming, expenseTotal] = await Promise.all([
    salesTotals(orgId, range),
    salesTotals(orgId, prev),
    db.select({ v: sumOf(payments.amountMinor) }).from(payments).where(and(eq(payments.orgId, orgId), gte(payments.receivedOn, range.from), lte(payments.receivedOn, range.to))),
    db.select({ v: sumOf(sql`${invoices.totalMinor} - ${invoices.paidMinor}`), n: countAll() }).from(invoices).where(and(eq(invoices.orgId, orgId), inArray(invoices.status, [...OPEN_STATUSES]))),
    db.select({ v: sumOf(sql`${invoices.totalMinor} - ${invoices.paidMinor}`), n: countAll() }).from(invoices).where(and(eq(invoices.orgId, orgId), eq(invoices.status, "overdue"))),
    db.select({ n: countAll() }).from(leads).where(and(eq(leads.orgId, orgId), gte(leads.createdAt, new Date(`${range.from}T00:00:00Z`)), lte(leads.createdAt, new Date(`${addDays(range.to, 1)}T00:00:00Z`)))),
    db.select({ n: countAll() }).from(contacts).where(eq(contacts.orgId, orgId)),
    db.select({ v: sumOf(sql`${items.stockQty} * ${items.costMinor}`) }).from(items).where(and(eq(items.orgId, orgId), sql`${items.stockQty} > 0`)),
    db.select({ id: items.id, name: items.name, sku: items.sku, qty: items.stockQty, level: items.reorderLevel }).from(items).where(and(eq(items.orgId, orgId), sql`${items.reorderLevel} > 0 and ${items.stockQty} <= ${items.reorderLevel}`)).orderBy(asc(items.stockQty)).limit(6),
    db.select({ date: invoices.issueDate, v: sumOf(invoices.totalMinor) }).from(invoices).where(and(eq(invoices.orgId, orgId), inArray(invoices.status, [...SOLD]), gte(invoices.issueDate, range.from), lte(invoices.issueDate, range.to))).groupBy(invoices.issueDate).orderBy(asc(invoices.issueDate)),
    db.select({ name: contacts.name, v: sumOf(invoices.totalMinor) }).from(invoices).innerJoin(contacts, eq(contacts.id, invoices.contactId)).where(and(eq(invoices.orgId, orgId), inArray(invoices.status, [...SOLD]), gte(invoices.issueDate, range.from), lte(invoices.issueDate, range.to))).groupBy(contacts.name).orderBy(desc(sumOf(invoices.totalMinor))).limit(5),
    db.select({ name: invoiceItems.description, v: sumOf(invoiceItems.totalMinor) }).from(invoiceItems).innerJoin(invoices, eq(invoices.id, invoiceItems.invoiceId)).where(and(eq(invoiceItems.orgId, orgId), inArray(invoices.status, [...SOLD]), gte(invoices.issueDate, range.from), lte(invoices.issueDate, range.to))).groupBy(invoiceItems.description).orderBy(desc(sumOf(invoiceItems.totalMinor))).limit(5),
    db.select().from(auditLogs).where(eq(auditLogs.orgId, orgId)).orderBy(desc(auditLogs.createdAt)).limit(8),
    db.select().from(tasks).where(and(eq(tasks.orgId, orgId), eq(tasks.done, false))).orderBy(asc(tasks.dueOn)).limit(5),
    db.select({ v: sumOf(expenses.amountMinor) }).from(expenses).where(and(eq(expenses.orgId, orgId), inArray(expenses.status, ["approved", "pending"]), gte(expenses.expenseDate, range.from), lte(expenses.expenseDate, range.to))),
  ]);
  const totalLeads = await db.select({ stage: leads.stage, n: countAll() }).from(leads).where(eq(leads.orgId, orgId)).groupBy(leads.stage);
  const converted = totalLeads.find((l) => l.stage === "converted")?.n ?? 0;
  const leadTotal = totalLeads.reduce((a, l) => a + l.n, 0);
  return {
    range,
    prevRange: prev,
    sales,
    prevSales,
    collectedMinor: collected[0].v,
    pendingMinor: pending[0].v,
    pendingCount: pending[0].n,
    overdueMinor: overdue[0].v,
    overdueCount: overdue[0].n,
    newLeads: newLeads[0].n,
    contactCount: contactCount[0].n,
    inventoryValueMinor: invValue[0].v,
    lowStock,
    series,
    topCustomers,
    topProducts,
    recent,
    upcoming,
    expenseMinor: expenseTotal[0].v,
    leadConversionPct: leadTotal ? Math.round((converted / leadTotal) * 100) : 0,
    todayRevenue: today,
  };
}

export type AgeingRow = { id: string; number: string; customer: string; dueDate: string; outstandingMinor: number; daysOverdue: number; bucket: string };

export async function receivablesAgeing(orgId: string, today: string): Promise<AgeingRow[]> {
  const rows = await db
    .select({ id: invoices.id, number: invoices.number, customer: contacts.name, dueDate: invoices.dueDate, total: invoices.totalMinor, paid: invoices.paidMinor })
    .from(invoices)
    .innerJoin(contacts, eq(contacts.id, invoices.contactId))
    .where(and(eq(invoices.orgId, orgId), inArray(invoices.status, [...OPEN_STATUSES])))
    .orderBy(asc(invoices.dueDate))
    .limit(500);
  return rows.map((r) => {
    const daysOverdue = Math.max(0, daysBetween(r.dueDate, today));
    const bucket = daysOverdue === 0 ? "Current" : daysOverdue <= 30 ? "1–30" : daysOverdue <= 60 ? "31–60" : daysOverdue <= 90 ? "61–90" : "90+";
    return { id: r.id, number: r.number, customer: r.customer, dueDate: r.dueDate, outstandingMinor: r.total - r.paid, daysOverdue, bucket };
  });
}

export async function taxSummary(orgId: string, r: DateRange) {
  const [totals] = await db
    .select({ taxable: sumOf(invoices.taxableMinor), cgst: sumOf(invoices.cgstMinor), sgst: sumOf(invoices.sgstMinor), igst: sumOf(invoices.igstMinor), n: countAll() })
    .from(invoices)
    .where(and(eq(invoices.orgId, orgId), inArray(invoices.status, [...SOLD]), gte(invoices.issueDate, r.from), lte(invoices.issueDate, r.to)));
  const hsn = await db
    .select({ hsn: sql<string>`coalesce(${invoiceItems.hsn}, '-')`, rate: invoiceItems.gstRateBp, taxable: sumOf(invoiceItems.taxableMinor), cgst: sumOf(invoiceItems.cgstMinor), sgst: sumOf(invoiceItems.sgstMinor), igst: sumOf(invoiceItems.igstMinor) })
    .from(invoiceItems)
    .innerJoin(invoices, eq(invoices.id, invoiceItems.invoiceId))
    .where(and(eq(invoiceItems.orgId, orgId), inArray(invoices.status, [...SOLD]), gte(invoices.issueDate, r.from), lte(invoices.issueDate, r.to)))
    .groupBy(sql`coalesce(${invoiceItems.hsn}, '-')`, invoiceItems.gstRateBp);
  return { totals, hsn };
}

export async function dailyCollections(orgId: string, from: string, to: string) {
  return db
    .select({ date: payments.receivedOn, value: sumOf(payments.amountMinor) })
    .from(payments)
    .where(and(eq(payments.orgId, orgId), gte(payments.receivedOn, from), lte(payments.receivedOn, to)))
    .groupBy(payments.receivedOn)
    .orderBy(asc(payments.receivedOn));
}

export async function demandByItem(orgId: string, from: string, to: string) {
  return db
    .select({ itemId: invoiceItems.itemId, qty: sumOf(invoiceItems.qty) })
    .from(invoiceItems)
    .innerJoin(invoices, eq(invoices.id, invoiceItems.invoiceId))
    .where(and(eq(invoiceItems.orgId, orgId), inArray(invoices.status, [...SOLD]), gte(invoices.issueDate, from), lte(invoices.issueDate, to), sql`${invoiceItems.itemId} is not null`))
    .groupBy(invoiceItems.itemId);
}
