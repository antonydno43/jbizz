import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq, inArray } from "drizzle-orm";
import { db, pool } from "@/db";
import { auditLogs, contacts, engineCommandHistory, engineFeedback, expenses, invoiceItems, invoices, items, memberships, organizations, payments, stockMovements, users } from "@/db/schema";
import { createContact, createLead, convertLead, moveLeadStage } from "@/server/domain/crm";
import { adjustStock, createItem } from "@/server/domain/inventory";
import { createInvoice, recordPayment, sendInvoice, voidInvoice } from "@/server/domain/invoices";
import { getInvoice } from "@/server/domain/queries";
import { plan, confirm, learn } from "@/engine/jai/server";
import type { AppContext } from "@/server/auth/context";
import type { Role } from "@/server/permissions/matrix";

const run = process.env.DATABASE_URL ? describe : describe.skip;
const tag = `it_${Date.now()}`;

run("integration: tenant-scoped business flows on real PostgreSQL", () => {
  let orgA: typeof organizations.$inferSelect;
  let orgB: typeof organizations.$inferSelect;
  let userId: string;
  let rajesh: string;
  let itemId: string;
  const actorA = () => ({ orgId: orgA.id, userId });
  const ctxFor = (org: typeof orgA, role: Role): AppContext => ({ user: { id: userId, email: `${tag}@example.com`, name: "Tester", sessionId: "s" }, org, role, orgs: [] });
  const today = new Date().toISOString().slice(0, 10);
  const due = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);

  beforeAll(async () => {
    const [u] = await db.insert(users).values({ email: `${tag}@example.com`, name: "Tester", passwordHash: "x" }).returning();
    userId = u.id;
    [orgA] = await db.insert(organizations).values({ name: `A ${tag}`, stateCode: "27", plan: "pro", autoDeductStock: true, timezone: "UTC" }).returning();
    [orgB] = await db.insert(organizations).values({ name: `B ${tag}`, stateCode: "27", plan: "pro", timezone: "UTC" }).returning();
    await db.insert(memberships).values([{ orgId: orgA.id, userId, role: "owner" }, { orgId: orgB.id, userId, role: "owner" }]);
    rajesh = await createContact(actorA(), { name: "Rajesh Kumar", email: `${tag}@rajesh.test`, phone: "9876543210", stateCode: "27" });
    itemId = await createItem(actorA(), { sku: "ABC", name: "Widget", unit: "pcs", priceMinor: 50000, costMinor: 20000, gstRateBp: 1800, reorderLevel: 3, openingQty: 10 });
  });

  afterAll(async () => {
    const ids = [orgA.id, orgB.id];
    await db.delete(payments).where(inArray(payments.orgId, ids));
    await db.delete(invoiceItems).where(inArray(invoiceItems.orgId, ids));
    await db.delete(invoices).where(inArray(invoices.orgId, ids));
    await db.delete(stockMovements).where(inArray(stockMovements.orgId, ids));
    await db.delete(engineFeedback).where(inArray(engineFeedback.orgId, ids));
    await db.delete(engineCommandHistory).where(inArray(engineCommandHistory.orgId, ids));
    await db.delete(expenses).where(inArray(expenses.orgId, ids));
    await db.delete(auditLogs).where(inArray(auditLogs.orgId, ids));
    await db.delete(contacts).where(inArray(contacts.orgId, ids));
    await db.delete(items).where(inArray(items.orgId, ids));
    await db.delete(organizations).where(inArray(organizations.id, ids));
    await db.delete(users).where(eq(users.id, userId));
    await pool.end();
  });

  it("blocks duplicate contacts inside an organization", async () => {
    await expect(createContact(actorA(), { name: "Rajesh K", phone: "98765 43210" })).rejects.toThrow(/already exists/);
  });

  it("issues gapless, unique invoice numbers even under concurrency", async () => {
    const results = await Promise.all(Array.from({ length: 6 }, () => createInvoice(actorA(), { contactId: rajesh, issueDate: today, dueDate: due, lines: [{ description: "Consulting", qty: 1, unitPriceMinor: 100000 }] })));
    const seqs = results.map((r) => Number(r.number.split("/").pop())).sort((a, b) => a - b);
    expect(seqs).toEqual([1, 2, 3, 4, 5, 6]);
    expect(results[0].number).toMatch(/^INV\/\d{4}-\d{2}\/0001$|^INV\/\d{4}-\d{2}\/000\d$/);
  });

  it("calculates GST with CGST+SGST in-state and totals reconcile", async () => {
    const r = await createInvoice(actorA(), { contactId: rajesh, issueDate: today, dueDate: due, lines: [{ itemId, qty: 2 }] });
    const data = await getInvoice(orgA.id, r.id);
    expect(data?.invoice.taxableMinor).toBe(100000);
    expect(data?.invoice.cgstMinor).toBe(9000);
    expect(data?.invoice.sgstMinor).toBe(9000);
    expect(data?.invoice.totalMinor).toBe(118000);
  });

  it("deducts stock on send, and refuses to go negative", async () => {
    const small = await createInvoice(actorA(), { contactId: rajesh, issueDate: today, dueDate: due, lines: [{ itemId, qty: 4 }] });
    await sendInvoice(actorA(), small.id);
    const [afterSend] = await db.select().from(items).where(eq(items.id, itemId));
    expect(afterSend.stockQty).toBe(6);
    const huge = await createInvoice(actorA(), { contactId: rajesh, issueDate: today, dueDate: due, lines: [{ itemId, qty: 100 }] });
    await expect(sendInvoice(actorA(), huge.id)).rejects.toThrow(/Not enough stock/);
    const [still] = await db.select().from(items).where(eq(items.id, itemId));
    expect(still.stockQty).toBe(6);
    const [h] = await db.select().from(invoices).where(eq(invoices.id, huge.id));
    expect(h.status).toBe("draft"); // transaction rolled back
  });

  it("keeps the cached stock equal to the ledger sum", async () => {
    await adjustStock(actorA(), { itemId, qtyDelta: 5, unitCostMinor: 30000, reason: "purchase" });
    const moves = await db.select().from(stockMovements).where(eq(stockMovements.itemId, itemId));
    const [it] = await db.select().from(items).where(eq(items.id, itemId));
    expect(moves.reduce((a, m) => a + m.qtyDelta, 0)).toBe(it.stockQty);
    expect(it.costMinor).toBeGreaterThan(20000); // weighted average moved toward 30000
  });

  it("handles partial and full payments, rejects over-payment and duplicate references", async () => {
    const inv = await createInvoice(actorA(), { contactId: rajesh, issueDate: today, dueDate: due, lines: [{ description: "Service", qty: 1, unitPriceMinor: 100000, gstRateBp: 0 }] });
    await expect(recordPayment(actorA(), { invoiceId: inv.id, amountMinor: 1000, method: "upi", receivedOn: today })).rejects.toThrow(/sent/);
    await sendInvoice(actorA(), inv.id);
    const first = await recordPayment(actorA(), { invoiceId: inv.id, amountMinor: 40000, method: "upi", reference: `${tag}-utr1`, receivedOn: today });
    expect(first.status).toBe("partially_paid");
    await expect(recordPayment(actorA(), { invoiceId: inv.id, amountMinor: 1000, method: "upi", reference: `${tag}-utr1`, receivedOn: today })).rejects.toThrow(/already recorded/);
    await expect(recordPayment(actorA(), { invoiceId: inv.id, amountMinor: 70000, method: "cash", receivedOn: today })).rejects.toThrow(/exceeds/);
    const last = await recordPayment(actorA(), { invoiceId: inv.id, amountMinor: 60000, method: "cash", receivedOn: today });
    expect(last.status).toBe("paid");
    await expect(voidInvoice(actorA(), inv.id)).rejects.toThrow();
  });

  it("isolates tenants: org B cannot read or modify org A data", async () => {
    const inv = await createInvoice(actorA(), { contactId: rajesh, issueDate: today, dueDate: due, lines: [{ description: "X", qty: 1, unitPriceMinor: 5000, gstRateBp: 0 }] });
    expect(await getInvoice(orgB.id, inv.id)).toBeNull();
    const actorB = { orgId: orgB.id, userId };
    await expect(sendInvoice(actorB, inv.id)).rejects.toThrow(/not found/i);
    await expect(createInvoice(actorB, { contactId: rajesh, issueDate: today, dueDate: due, lines: [{ description: "Y", qty: 1, unitPriceMinor: 1 }] })).rejects.toThrow(/Customer not found/);
    await expect(adjustStock(actorB, { itemId, qtyDelta: 1, reason: "adjustment" })).rejects.toThrow(/Item not found/);
  });

  it("CRM: converts a lead, linking an existing contact, and enforces stage rules", async () => {
    const leadId = await createLead(actorA(), { title: "Deal", contactName: "Rajesh Kumar", email: `${tag}@rajesh.test`, source: "referral", valueMinor: 5000000 });
    await moveLeadStage(actorA(), leadId, "proposal");
    const contactId = await convertLead(actorA(), leadId);
    expect(contactId).toBe(rajesh);
    await expect(moveLeadStage(actorA(), leadId, "lost")).rejects.toThrow(/already converted/);
  });

  it("JAI: propose → confirm → executes once through the domain service and audits", async () => {
    const ctx = ctxFor(orgA, "owner");
    const p = await plan(ctx, "Create an invoice for Rajesh for 12,000");
    expect(p.status).toBe("proposal");
    expect(p.commandId).toBeTruthy();
    const before = await db.select().from(invoices).where(eq(invoices.orgId, orgA.id));
    const done = await confirm(ctx, p.commandId as string);
    expect(done.status).toBe("executed");
    const after = await db.select().from(invoices).where(eq(invoices.orgId, orgA.id));
    expect(after.length).toBe(before.length + 1);
    const again = await confirm(ctx, p.commandId as string);
    expect(again.status).toBe("error"); // replay protection
    expect((await db.select().from(invoices).where(eq(invoices.orgId, orgA.id))).length).toBe(after.length);
    const audits = await db.select().from(auditLogs).where(eq(auditLogs.orgId, orgA.id));
    expect(audits.some((a) => a.action === "jai.executed")).toBe(true);
    await learn(ctx, { commandId: p.commandId as string, feedbackType: "accepted" });
  });

  it("JAI: validates entities against the database and asks for clarification", async () => {
    const ctx = ctxFor(orgA, "owner");
    expect((await plan(ctx, "Create an invoice for Zzyzx for 500")).status).toBe("clarify");
    expect((await plan(ctx, "Create an invoice for Rajesh")).status).toBe("clarify");
    expect((await plan(ctx, "tell me a joke")).status).toBe("clarify");
  });

  it("JAI: adds stock by SKU after confirmation and answers read-only questions", async () => {
    const ctx = ctxFor(orgA, "owner");
    const [before] = await db.select().from(items).where(eq(items.id, itemId));
    const p = await plan(ctx, "Add 7 units of product ABC");
    expect(p.status).toBe("proposal");
    expect((await confirm(ctx, p.commandId as string)).status).toBe("executed");
    const [after] = await db.select().from(items).where(eq(items.id, itemId));
    expect(after.stockQty).toBe(before.stockQty + 7);
    expect((await plan(ctx, "Check stock of product ABC")).status).toBe("info");
    expect((await plan(ctx, "Show me today's sales")).status).toBe("info");
    expect((await plan(ctx, "Which customers have pending payments?")).status).toBe("info");
    const f = await plan(ctx, "Forecast my cash flow for the next 30 days");
    expect(f.lines.join(" ")).toMatch(/estimate/i);
  });

  it("JAI: cannot bypass RBAC — viewers and sales roles are denied restricted actions", async () => {
    const viewer = ctxFor(orgA, "viewer");
    expect((await plan(viewer, "Show me today's sales")).status).toBe("denied");
    const sales = ctxFor(orgA, "sales");
    expect((await plan(sales, "Record payment of 1000 from Rajesh")).status).toBe("denied");
    expect((await plan(sales, "Add 5 units of product ABC")).status).toBe("denied");
  });

  it("JAI: proposals cannot be confirmed by another organization or user", async () => {
    const ctxA = ctxFor(orgA, "owner");
    const p = await plan(ctxA, "Add 1 units of product ABC");
    const res = await confirm(ctxFor(orgB, "owner"), p.commandId as string);
    expect(res.status).toBe("error");
    const [row] = await db.select().from(engineCommandHistory).where(eq(engineCommandHistory.id, p.commandId as string));
    expect(row.status).toBe("proposed");
  });
});
