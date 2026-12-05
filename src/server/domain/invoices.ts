import { and, eq, inArray, lt, sql } from "drizzle-orm";
import { db } from "@/db";
import { contacts, invoiceItems, invoices, items, organizations, payments } from "@/db/schema";
import { financialYear } from "@/lib/dates";
import { DomainError } from "./errors";
import { writeAudit, type Actor } from "./audit";
import { calculateGst, GstInputError, invoiceNumber, type GstLineInput } from "./gst";
import { assertTransition, OPEN_STATUSES, statusAfterPayment, type InvoiceStatus } from "./invoice-status";
import { assertWithinPlan } from "./limits";
import { recordMovement } from "./inventory";

export type InvoiceLine = {
  itemId?: string | null;
  description?: string;
  hsn?: string | null;
  qty: number;
  unitPriceMinor?: number;
  discountMinor?: number;
  gstRateBp?: number;
};

export type CreateInvoiceInput = {
  contactId: string;
  issueDate: string;
  dueDate: string;
  placeOfSupply?: string;
  reverseCharge?: boolean;
  notes?: string;
  lines: InvoiceLine[];
};

/** Marks sent / partially-paid invoices past their due date as overdue (valid transitions only). */
export async function refreshOverdue(orgId: string, today: string): Promise<void> {
  await db
    .update(invoices)
    .set({ status: "overdue" })
    .where(and(eq(invoices.orgId, orgId), inArray(invoices.status, ["sent", "partially_paid"]), lt(invoices.dueDate, today)));
}

/**
 * Creates a draft invoice. Everything happens in ONE transaction:
 * plan check → tax calculation → gapless number from the per-org/per-FY counter row (row-locked by
 * INSERT … ON CONFLICT DO UPDATE) → invoice + lines → audit. A rollback also rolls back the counter,
 * so numbers never have gaps.
 */
export async function createInvoice(actor: Actor, input: CreateInvoiceInput): Promise<{ id: string; number: string; totalMinor: number }> {
  return db.transaction(async (tx) => {
    const [org] = await tx.select().from(organizations).where(eq(organizations.id, actor.orgId)).limit(1);
    if (!org) throw new DomainError("Organization not found");
    await assertWithinPlan(tx, org, "invoices");
    const [contact] = await tx
      .select()
      .from(contacts)
      .where(and(eq(contacts.id, input.contactId), eq(contacts.orgId, actor.orgId)))
      .limit(1);
    if (!contact) throw new DomainError("Customer not found");
    if (input.dueDate < input.issueDate) throw new DomainError("Due date cannot be before the issue date");

    const itemIds = input.lines.flatMap((l) => (l.itemId ? [l.itemId] : []));
    const itemRows = itemIds.length ? await tx.select().from(items).where(and(eq(items.orgId, actor.orgId), inArray(items.id, itemIds))) : [];

    const gstLines: GstLineInput[] = input.lines.map((l, idx) => {
      const it = l.itemId ? itemRows.find((r) => r.id === l.itemId) : undefined;
      if (l.itemId && !it) throw new DomainError(`Line ${idx + 1}: item not found`);
      const description = (l.description?.trim() || it?.name || "").slice(0, 200);
      if (!description) throw new DomainError(`Line ${idx + 1}: description is required`);
      return {
        description,
        hsn: l.hsn || it?.hsn || null,
        qty: l.qty,
        unitPriceMinor: l.unitPriceMinor ?? it?.priceMinor ?? 0,
        discountMinor: l.discountMinor,
        gstRateBp: l.gstRateBp ?? it?.gstRateBp ?? org.defaultGstBp,
      };
    });

    const placeOfSupply = input.placeOfSupply || contact.stateCode || org.stateCode;
    let totals;
    try {
      totals = calculateGst({ lines: gstLines, supplierStateCode: org.stateCode, placeOfSupplyStateCode: placeOfSupply, reverseCharge: input.reverseCharge });
    } catch (e) {
      if (e instanceof GstInputError) throw new DomainError(e.message);
      throw e;
    }

    const fy = financialYear(input.issueDate, org.fyStartMonth).label;
    const counter = await tx.execute(
      sql`insert into invoice_counters (org_id, fy, last_number) values (${org.id}, ${fy}, 1)
          on conflict (org_id, fy) do update set last_number = invoice_counters.last_number + 1
          returning last_number`,
    );
    const seq = Number((counter.rows[0] as { last_number: number | string }).last_number);
    const number = invoiceNumber(org.invoicePrefix, fy, seq);

    const [inv] = await tx
      .insert(invoices)
      .values({
        orgId: org.id,
        number,
        contactId: contact.id,
        issueDate: input.issueDate,
        dueDate: input.dueDate,
        placeOfSupply,
        reverseCharge: totals.reverseCharge,
        subtotalMinor: totals.subtotalMinor,
        discountMinor: totals.discountMinor,
        taxableMinor: totals.taxableMinor,
        cgstMinor: totals.cgstMinor,
        sgstMinor: totals.sgstMinor,
        igstMinor: totals.igstMinor,
        roundOffMinor: totals.roundOffMinor,
        totalMinor: totals.totalMinor,
        notes: input.notes?.slice(0, 1000) || null,
        createdBy: actor.userId,
      })
      .returning({ id: invoices.id });

    await tx.insert(invoiceItems).values(
      totals.lines.map((l, idx) => ({
        orgId: org.id,
        invoiceId: inv.id,
        itemId: input.lines[idx].itemId ?? null,
        description: l.description,
        hsn: l.hsn,
        qty: l.qty,
        unitPriceMinor: l.unitPriceMinor,
        discountMinor: l.discountMinor,
        gstRateBp: l.gstRateBp,
        taxableMinor: l.taxableMinor,
        cgstMinor: l.cgstMinor,
        sgstMinor: l.sgstMinor,
        igstMinor: l.igstMinor,
        totalMinor: l.totalMinor,
      })),
    );
    await writeAudit(tx, { orgId: org.id, userId: actor.userId, action: "invoice.created", entityType: "invoice", entityId: inv.id, metadata: { number, totalMinor: totals.totalMinor } });
    return { id: inv.id, number, totalMinor: totals.totalMinor };
  });
}

async function lockInvoice(tx: Parameters<Parameters<typeof db.transaction>[0]>[0], orgId: string, invoiceId: string) {
  const [inv] = await tx
    .select()
    .from(invoices)
    .where(and(eq(invoices.id, invoiceId), eq(invoices.orgId, orgId)))
    .for("update");
  if (!inv) throw new DomainError("Invoice not found");
  return inv;
}

/** draft → sent. Optionally deducts stock (org setting) in the same transaction. */
export async function sendInvoice(actor: Actor, invoiceId: string): Promise<void> {
  await db.transaction(async (tx) => {
    const inv = await lockInvoice(tx, actor.orgId, invoiceId);
    try {
      assertTransition(inv.status as InvoiceStatus, "sent");
    } catch {
      throw new DomainError("Only draft invoices can be marked as sent");
    }
    const [org] = await tx.select().from(organizations).where(eq(organizations.id, actor.orgId));
    if (org?.autoDeductStock) {
      const lines = await tx.select().from(invoiceItems).where(and(eq(invoiceItems.invoiceId, inv.id), eq(invoiceItems.orgId, actor.orgId)));
      for (const l of lines) {
        if (l.itemId) await recordMovement(tx, { orgId: actor.orgId, userId: actor.userId, itemId: l.itemId, qtyDelta: -l.qty, reason: "sale", refType: "invoice", refId: inv.id, note: inv.number });
      }
    }
    await tx.update(invoices).set({ status: "sent" }).where(eq(invoices.id, inv.id));
    await writeAudit(tx, { orgId: actor.orgId, userId: actor.userId, action: "invoice.sent", entityType: "invoice", entityId: inv.id, metadata: { number: inv.number } });
  });
}

export async function voidInvoice(actor: Actor, invoiceId: string): Promise<void> {
  await db.transaction(async (tx) => {
    const inv = await lockInvoice(tx, actor.orgId, invoiceId);
    if (inv.paidMinor > 0) throw new DomainError("Invoices with payments cannot be voided. Issue a credit note instead.");
    try {
      assertTransition(inv.status as InvoiceStatus, "void");
    } catch {
      throw new DomainError("This invoice cannot be voided");
    }
    await tx.update(invoices).set({ status: "void" }).where(eq(invoices.id, inv.id));
    await writeAudit(tx, { orgId: actor.orgId, userId: actor.userId, action: "invoice.voided", entityType: "invoice", entityId: inv.id, metadata: { number: inv.number } });
  });
}

/**
 * Records a payment against an invoice. Locks the invoice row, rejects over-payment and duplicate
 * references (idempotency), and updates the status through the transition guard.
 */
export async function recordPayment(
  actor: Actor,
  input: { invoiceId: string; amountMinor: number; method: string; reference?: string | null; receivedOn: string },
): Promise<{ paymentId: string; status: InvoiceStatus }> {
  return db.transaction(async (tx) => {
    const inv = await lockInvoice(tx, actor.orgId, input.invoiceId);
    const from = inv.status as InvoiceStatus;
    if (!OPEN_STATUSES.includes(from)) throw new DomainError("Payments can only be recorded on sent, partially paid or overdue invoices");
    if (!Number.isSafeInteger(input.amountMinor) || input.amountMinor <= 0) throw new DomainError("Payment amount must be greater than zero");
    const outstanding = inv.totalMinor - inv.paidMinor;
    if (input.amountMinor > outstanding) throw new DomainError("Payment exceeds the outstanding balance");
    const reference = input.reference?.trim() || null;
    if (reference) {
      const [dup] = await tx.select({ id: payments.id }).from(payments).where(and(eq(payments.orgId, actor.orgId), eq(payments.reference, reference))).limit(1);
      if (dup) throw new DomainError("A payment with this reference was already recorded");
    }
    const [pay] = await tx
      .insert(payments)
      .values({ orgId: actor.orgId, invoiceId: inv.id, amountMinor: input.amountMinor, method: input.method, reference, receivedOn: input.receivedOn, createdBy: actor.userId })
      .returning({ id: payments.id });
    const paid = inv.paidMinor + input.amountMinor;
    const to = statusAfterPayment(inv.totalMinor, paid);
    assertTransition(from, to);
    await tx.update(invoices).set({ paidMinor: paid, status: to }).where(eq(invoices.id, inv.id));
    await writeAudit(tx, { orgId: actor.orgId, userId: actor.userId, action: "payment.recorded", entityType: "payment", entityId: pay.id, metadata: { invoice: inv.number, amountMinor: input.amountMinor, method: input.method } });
    return { paymentId: pay.id, status: to };
  });
}
