"use server";

import { createHash, randomBytes } from "node:crypto";
import { and, eq, isNull, gt, sql } from "drizzle-orm";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z, ZodError } from "zod";
import { db } from "@/db";
import { expenses, invitations, memberships, organizations, LEAD_STAGES } from "@/db/schema";
import { actorOf, getContext, requireContext, requireUser } from "@/server/auth/context";
import { ORG_COOKIE } from "@/server/auth/session";
import { DomainError, userMessage } from "@/server/domain/errors";
import { writeAudit } from "@/server/domain/audit";
import { assertWithinPlan } from "@/server/domain/limits";
import { createContact, convertLead, createLead, createTask, moveLeadStage, toggleTask } from "@/server/domain/crm";
import { createInvoice, recordPayment, sendInvoice, voidInvoice } from "@/server/domain/invoices";
import { adjustStock, createItem } from "@/server/domain/inventory";
import { canManageMember, can, ROLES, type Role } from "@/server/permissions/matrix";
import { isValidGstin, stateFromGstin, STATE_CODES } from "@/lib/india";
import { parseMoneyToMinor } from "@/lib/money";
import { confirm as jaiConfirm, learn as jaiLearn, plan as jaiPlan, reject as jaiReject, type JaiResult } from "@/engine/jai/server";

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const opt = (fd: FormData, k: string) => str(fd, k) || null;
const iso = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a valid date");
const withMsg = (path: string, key: "ok" | "error" | "link", msg: string) => `${path}${path.includes("?") ? "&" : "?"}${key}=${encodeURIComponent(msg)}`;

/** Runs a mutation; on failure redirects back with a sanitized message. Redirects are performed outside try/catch. */
async function guard(failPath: string, fn: () => Promise<string>): Promise<never> {
  let dest: string;
  try {
    dest = await fn();
  } catch (e) {
    if (e instanceof ZodError) dest = withMsg(failPath, "error", e.issues[0].message);
    else {
      if (!(e instanceof DomainError)) console.error("Action failed", e);
      dest = withMsg(failPath, "error", userMessage(e));
    }
  }
  return redirect(dest);
}

function money(fd: FormData, k: string, label: string): number {
  const v = parseMoneyToMinor(str(fd, k));
  if (v === null) throw new DomainError(`${label}: enter a valid amount (up to 2 decimals)`);
  return v;
}

/* ───────── organization ───────── */
export async function createOrganizationAction(fd: FormData): Promise<void> {
  const user = await requireUser();
  const input = z
    .object({
      name: z.string().trim().min(2, "Enter your business name").max(120),
      gstin: z.string().trim().toUpperCase().optional(),
      stateCode: z.string().refine((s) => !!STATE_CODES[s], "Choose a state"),
      address: z.string().trim().max(300).optional(),
      fyStartMonth: z.coerce.number().int().min(1).max(12),
    })
    .parse({ name: fd.get("name"), gstin: str(fd, "gstin") || undefined, stateCode: fd.get("stateCode"), address: str(fd, "address") || undefined, fyStartMonth: fd.get("fyStartMonth") ?? 4 });
  await guard("/onboarding", async () => {
    let stateCode = input.stateCode;
    if (input.gstin) {
      if (!isValidGstin(input.gstin)) throw new DomainError("That GSTIN is not valid (check the 15 characters).");
      stateCode = stateFromGstin(input.gstin) ?? stateCode;
    }
    const id = await db.transaction(async (tx) => {
      const [org] = await tx.insert(organizations).values({ name: input.name, gstin: input.gstin || null, stateCode, address: input.address || null, fyStartMonth: input.fyStartMonth }).returning({ id: organizations.id });
      await tx.insert(memberships).values({ orgId: org.id, userId: user.id, role: "owner" });
      await writeAudit(tx, { orgId: org.id, userId: user.id, action: "org.created", entityType: "organization", entityId: org.id });
      return org.id;
    });
    (await cookies()).set(ORG_COOKIE, id, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 365 });
    return withMsg("/app", "ok", "Your workspace is ready.");
  });
}

export async function switchOrgAction(fd: FormData): Promise<void> {
  const s = await getContext();
  if (!s) redirect("/sign-in");
  const orgId = str(fd, "orgId");
  const [m] = await db.select({ id: memberships.id }).from(memberships).where(and(eq(memberships.userId, s.user.id), eq(memberships.orgId, orgId))).limit(1);
  if (m) (await cookies()).set(ORG_COOKIE, orgId, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 365 });
  redirect("/app");
}

export async function updateOrganizationAction(fd: FormData): Promise<void> {
  const ctx = await requireContext("settings.manage");
  await guard("/app/settings/organization", async () => {
    const input = z
      .object({
        name: z.string().trim().min(2).max(120),
        gstin: z.string().trim().toUpperCase().optional(),
        stateCode: z.string().refine((s) => !!STATE_CODES[s], "Choose a state"),
        address: z.string().trim().max(300).optional(),
        invoicePrefix: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{1,8}$/, "Invoice prefix: 1–8 letters or digits"),
        defaultGstBp: z.coerce.number().int().min(0).max(2800),
        timezone: z.string().refine((tz) => { try { new Intl.DateTimeFormat("en", { timeZone: tz }); return true; } catch { return false; } }, "Unknown timezone"),
        fyStartMonth: z.coerce.number().int().min(1).max(12),
      })
      .parse({ name: fd.get("name"), gstin: str(fd, "gstin") || undefined, stateCode: fd.get("stateCode"), address: str(fd, "address") || undefined, invoicePrefix: fd.get("invoicePrefix"), defaultGstBp: fd.get("defaultGstBp"), timezone: fd.get("timezone"), fyStartMonth: fd.get("fyStartMonth") });
    if (input.gstin && !isValidGstin(input.gstin)) throw new DomainError("That GSTIN is not valid.");
    await db.update(organizations).set({ name: input.name, gstin: input.gstin || null, stateCode: input.gstin ? (stateFromGstin(input.gstin) ?? input.stateCode) : input.stateCode, address: input.address || null, invoicePrefix: input.invoicePrefix, defaultGstBp: input.defaultGstBp, timezone: input.timezone, fyStartMonth: input.fyStartMonth, autoDeductStock: fd.get("autoDeductStock") === "on", allowNegativeStock: fd.get("allowNegativeStock") === "on" }).where(eq(organizations.id, ctx.org.id));
    await writeAudit(db, { orgId: ctx.org.id, userId: ctx.user.id, action: "org.updated", entityType: "organization", entityId: ctx.org.id });
    revalidatePath("/app", "layout");
    return withMsg("/app/settings/organization", "ok", "Settings saved.");
  });
}

/* ───────── CRM ───────── */
export async function createContactAction(fd: FormData): Promise<void> {
  const ctx = await requireContext("crm.write");
  await guard("/app/crm/contacts/new", async () => {
    const gstin = str(fd, "gstin").toUpperCase();
    if (gstin && !isValidGstin(gstin)) throw new DomainError("That GSTIN is not valid.");
    const email = str(fd, "email");
    if (email) z.string().email("Enter a valid email").parse(email);
    const name = z.string().min(1, "Name is required").max(120).parse(str(fd, "name"));
    await createContact(actorOf(ctx), { name, email: email || null, phone: opt(fd, "phone"), companyName: opt(fd, "companyName"), gstin: gstin || null, stateCode: gstin ? stateFromGstin(gstin) : opt(fd, "stateCode"), notes: opt(fd, "notes") });
    return withMsg("/app/crm/contacts", "ok", "Contact added.");
  });
}

export async function createLeadAction(fd: FormData): Promise<void> {
  const ctx = await requireContext("crm.write");
  await guard("/app/crm/leads/new", async () => {
    const contactName = z.string().min(1, "Contact name is required").max(120).parse(str(fd, "contactName"));
    const value = str(fd, "value") ? money(fd, "value", "Value") : 0;
    const follow = str(fd, "followUp");
    if (follow) iso.parse(follow);
    const id = await createLead(actorOf(ctx), { title: str(fd, "title") || `Lead: ${contactName}`, contactName, email: opt(fd, "email"), phone: opt(fd, "phone"), source: str(fd, "source") || "manual", valueMinor: value, nextFollowUpOn: follow || null, notes: opt(fd, "notes") });
    return withMsg(`/app/crm/leads/${id}`, "ok", "Lead created and scored.");
  });
}

export async function moveLeadAction(fd: FormData): Promise<void> {
  const ctx = await requireContext("crm.write");
  const leadId = str(fd, "leadId");
  const back = str(fd, "back") === "pipeline" ? "/app/crm/pipeline" : `/app/crm/leads/${leadId}`;
  await guard(back, async () => {
    const stage = z.enum(LEAD_STAGES).parse(str(fd, "stage"));
    await moveLeadStage(actorOf(ctx), leadId, stage);
    return withMsg(back, "ok", `Moved to ${stage}.`);
  });
}

export async function convertLeadAction(fd: FormData): Promise<void> {
  const ctx = await requireContext("crm.write");
  const leadId = str(fd, "leadId");
  await guard(`/app/crm/leads/${leadId}`, async () => {
    const contactId = await convertLead(actorOf(ctx), leadId);
    return withMsg(`/app/crm/contacts/${contactId}`, "ok", "Lead converted to a customer.");
  });
}

export async function createTaskAction(fd: FormData): Promise<void> {
  const ctx = await requireContext("crm.write");
  const back = str(fd, "back") || "/app/crm/tasks";
  await guard(back.startsWith("/app/") ? back : "/app/crm/tasks", async () => {
    const title = z.string().min(1, "Task title is required").max(200).parse(str(fd, "title"));
    const due = str(fd, "dueOn");
    if (due) iso.parse(due);
    await createTask(actorOf(ctx), { title, dueOn: due || null, leadId: opt(fd, "leadId"), contactId: opt(fd, "contactId") });
    return withMsg(back.startsWith("/app/") ? back : "/app/crm/tasks", "ok", "Task added.");
  });
}

export async function toggleTaskAction(fd: FormData): Promise<void> {
  const ctx = await requireContext("crm.write");
  await toggleTask(actorOf(ctx), str(fd, "taskId"), str(fd, "done") === "1");
  revalidatePath("/app/crm/tasks");
  redirect("/app/crm/tasks");
}

/* ───────── sales ───────── */
export async function createInvoiceAction(fd: FormData): Promise<void> {
  const ctx = await requireContext("sales.write");
  await guard("/app/sales/invoices/new", async () => {
    const contactId = z.string().uuid("Choose a customer").parse(str(fd, "contactId"));
    const lines = [];
    for (let i = 0; i < 6; i++) {
      const itemId = str(fd, `item_${i}`);
      const desc = str(fd, `desc_${i}`);
      if (!itemId && !desc) continue;
      const qty = Number(str(fd, `qty_${i}`) || "1");
      if (!Number.isInteger(qty) || qty <= 0) throw new DomainError(`Line ${i + 1}: quantity must be a whole number`);
      const priceStr = str(fd, `price_${i}`);
      const price = priceStr ? parseMoneyToMinor(priceStr) : undefined;
      if (priceStr && price === null) throw new DomainError(`Line ${i + 1}: invalid price`);
      const discStr = str(fd, `disc_${i}`);
      const disc = discStr ? parseMoneyToMinor(discStr) : undefined;
      if (discStr && disc === null) throw new DomainError(`Line ${i + 1}: invalid discount`);
      const gst = str(fd, `gst_${i}`);
      if (!itemId && price === undefined) throw new DomainError(`Line ${i + 1}: enter a price`);
      lines.push({ itemId: itemId || null, description: desc || undefined, qty, unitPriceMinor: price ?? undefined, discountMinor: disc ?? undefined, gstRateBp: gst ? Number(gst) : undefined });
    }
    if (!lines.length) throw new DomainError("Add at least one line item");
    const issue = iso.parse(str(fd, "issueDate"));
    const due = iso.parse(str(fd, "dueDate"));
    const r = await createInvoice(actorOf(ctx), { contactId, issueDate: issue, dueDate: due, placeOfSupply: opt(fd, "placeOfSupply") ?? undefined, reverseCharge: fd.get("reverseCharge") === "on", notes: str(fd, "notes"), lines });
    return withMsg(`/app/sales/invoices/${r.id}`, "ok", `Invoice ${r.number} created as a draft.`);
  });
}

export async function sendInvoiceAction(fd: FormData): Promise<void> {
  const ctx = await requireContext("sales.write");
  const id = str(fd, "invoiceId");
  await guard(`/app/sales/invoices/${id}`, async () => {
    await sendInvoice(actorOf(ctx), id);
    return withMsg(`/app/sales/invoices/${id}`, "ok", "Invoice marked as sent. (Email/WhatsApp delivery needs a configured integration.)");
  });
}

export async function voidInvoiceAction(fd: FormData): Promise<void> {
  const ctx = await requireContext("sales.write");
  const id = str(fd, "invoiceId");
  await guard(`/app/sales/invoices/${id}`, async () => {
    await voidInvoice(actorOf(ctx), id);
    return withMsg(`/app/sales/invoices/${id}`, "ok", "Invoice voided.");
  });
}

export async function recordPaymentAction(fd: FormData): Promise<void> {
  const ctx = await requireContext("payments.write");
  const id = str(fd, "invoiceId");
  await guard(`/app/sales/invoices/${id}`, async () => {
    const method = z.enum(["cash", "upi", "bank_transfer", "card", "cheque", "other"]).parse(str(fd, "method"));
    const r = await recordPayment(actorOf(ctx), { invoiceId: id, amountMinor: money(fd, "amount", "Amount"), method, reference: opt(fd, "reference"), receivedOn: iso.parse(str(fd, "receivedOn")) });
    return withMsg(`/app/sales/invoices/${id}`, "ok", `Payment recorded. Invoice is ${r.status.replace("_", " ")}.`);
  });
}

export async function createExpenseAction(fd: FormData): Promise<void> {
  const ctx = await requireContext("expenses.write");
  await guard("/app/sales/expenses/new", async () => {
    const category = z.string().min(1, "Category is required").max(60).parse(str(fd, "category"));
    const amount = money(fd, "amount", "Amount");
    const tax = str(fd, "tax") ? money(fd, "tax", "Tax") : 0;
    const autoApprove = can(ctx.role, "expenses.approve");
    const [row] = await db.insert(expenses).values({ orgId: ctx.org.id, category, vendor: opt(fd, "vendor"), description: opt(fd, "description"), amountMinor: amount, taxMinor: tax, paymentMethod: str(fd, "paymentMethod") || "cash", status: autoApprove ? "approved" : "pending", expenseDate: iso.parse(str(fd, "expenseDate")), createdBy: ctx.user.id }).returning({ id: expenses.id });
    await writeAudit(db, { orgId: ctx.org.id, userId: ctx.user.id, action: "expense.created", entityType: "expense", entityId: row.id, metadata: { amountMinor: amount } });
    return withMsg("/app/sales/expenses", "ok", autoApprove ? "Expense recorded." : "Expense submitted for approval.");
  });
}

export async function setExpenseStatusAction(fd: FormData): Promise<void> {
  const ctx = await requireContext("expenses.approve");
  const status = z.enum(["approved", "rejected"]).parse(str(fd, "status"));
  const id = str(fd, "expenseId");
  await db.update(expenses).set({ status }).where(and(eq(expenses.id, id), eq(expenses.orgId, ctx.org.id)));
  await writeAudit(db, { orgId: ctx.org.id, userId: ctx.user.id, action: `expense.${status}`, entityType: "expense", entityId: id });
  redirect(withMsg("/app/sales/expenses", "ok", `Expense ${status}.`));
}

/* ───────── inventory ───────── */
export async function createItemAction(fd: FormData): Promise<void> {
  const ctx = await requireContext("inventory.write");
  await guard("/app/inventory/items/new", async () => {
    const sku = z.string().min(1, "SKU is required").max(40).regex(/^[A-Za-z0-9._\/-]+$/, "SKU: letters, digits, . _ / - only").parse(str(fd, "sku"));
    const name = z.string().min(1, "Name is required").max(160).parse(str(fd, "name"));
    const intField = (k: string, label: string) => {
      const n = Number(str(fd, k) || "0");
      if (!Number.isInteger(n) || n < 0) throw new DomainError(`${label}: enter a whole number`);
      return n;
    };
    const id = await createItem(actorOf(ctx), { sku, name, hsn: opt(fd, "hsn"), unit: str(fd, "unit") || "pcs", priceMinor: money(fd, "price", "Price"), costMinor: str(fd, "cost") ? money(fd, "cost", "Cost") : 0, gstRateBp: Number(str(fd, "gst") || "1800"), reorderLevel: intField("reorderLevel", "Reorder level"), openingQty: intField("openingQty", "Opening stock") });
    return withMsg(`/app/inventory/items/${id}`, "ok", "Item created.");
  });
}

export async function adjustStockAction(fd: FormData): Promise<void> {
  const ctx = await requireContext("inventory.write");
  const itemId = str(fd, "itemId");
  await guard(`/app/inventory/items/${itemId}`, async () => {
    const qty = Number(str(fd, "qty"));
    if (!Number.isInteger(qty) || qty === 0) throw new DomainError("Enter a non-zero whole number (negative to remove stock)");
    const reason = z.enum(["purchase", "adjustment"]).parse(str(fd, "reason"));
    const cost = str(fd, "unitCost") ? money(fd, "unitCost", "Unit cost") : null;
    const r = await adjustStock(actorOf(ctx), { itemId, qtyDelta: qty, unitCostMinor: reason === "purchase" ? cost : null, reason, note: str(fd, "note").slice(0, 200) });
    return withMsg(`/app/inventory/items/${itemId}`, "ok", `Stock updated. On hand: ${r.newQty}.`);
  });
}

/* ───────── team ───────── */
const sha = (v: string) => createHash("sha256").update(v).digest("hex");

export async function inviteMemberAction(fd: FormData): Promise<void> {
  const ctx = await requireContext("team.manage");
  await guard("/app/team/invitations", async () => {
    const email = z.string().trim().toLowerCase().email("Enter a valid email").parse(str(fd, "email"));
    const role = z.enum(["admin", "accountant", "sales", "staff", "viewer"]).parse(str(fd, "role"));
    if (!canManageMember(ctx.role, role, role)) throw new DomainError("You cannot assign that role.");
    await assertWithinPlan(db, ctx.org, "users");
    const token = randomBytes(32).toString("base64url");
    const [inv] = await db.insert(invitations).values({ orgId: ctx.org.id, email, role, tokenHash: sha(token), invitedBy: ctx.user.id, expiresAt: new Date(Date.now() + 7 * 86400000) }).returning({ id: invitations.id });
    await writeAudit(db, { orgId: ctx.org.id, userId: ctx.user.id, action: "team.invited", entityType: "invitation", entityId: inv.id, metadata: { role } });
    return withMsg("/app/team/invitations", "link", `/accept-invitation?token=${token}`);
  });
}

export async function revokeInvitationAction(fd: FormData): Promise<void> {
  const ctx = await requireContext("team.manage");
  const id = str(fd, "invitationId");
  await db.update(invitations).set({ revokedAt: new Date() }).where(and(eq(invitations.id, id), eq(invitations.orgId, ctx.org.id), isNull(invitations.acceptedAt)));
  await writeAudit(db, { orgId: ctx.org.id, userId: ctx.user.id, action: "team.invitation_revoked", entityType: "invitation", entityId: id });
  redirect(withMsg("/app/team/invitations", "ok", "Invitation revoked."));
}

export async function acceptInvitationAction(fd: FormData): Promise<void> {
  const user = await requireUser();
  const token = str(fd, "token");
  await guard(`/accept-invitation?token=${encodeURIComponent(token)}`, async () => {
    const orgId = await db.transaction(async (tx) => {
      const [inv] = await tx.select().from(invitations).where(and(eq(invitations.tokenHash, sha(token)), isNull(invitations.acceptedAt), isNull(invitations.revokedAt), gt(invitations.expiresAt, new Date()))).for("update");
      // Same message for unknown/expired/mismatched-email invitations: no information leak.
      if (!inv || inv.email !== user.email.toLowerCase()) throw new DomainError("This invitation is invalid, expired, or was sent to a different email address.");
      await tx.insert(memberships).values({ orgId: inv.orgId, userId: user.id, role: inv.role }).onConflictDoNothing();
      await tx.update(invitations).set({ acceptedAt: new Date() }).where(eq(invitations.id, inv.id));
      await writeAudit(tx, { orgId: inv.orgId, userId: user.id, action: "team.invitation_accepted", entityType: "invitation", entityId: inv.id, metadata: { role: inv.role } });
      return inv.orgId;
    });
    (await cookies()).set(ORG_COOKIE, orgId, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 365 });
    return withMsg("/app", "ok", "You have joined the workspace.");
  });
}

export async function changeRoleAction(fd: FormData): Promise<void> {
  const ctx = await requireContext("team.manage");
  await guard("/app/team/members", async () => {
    const memberId = str(fd, "membershipId");
    const newRole = z.enum(ROLES).parse(str(fd, "role"));
    const [target] = await db.select().from(memberships).where(and(eq(memberships.id, memberId), eq(memberships.orgId, ctx.org.id))).limit(1);
    if (!target) throw new DomainError("Member not found");
    if (target.userId === ctx.user.id) throw new DomainError("You cannot change your own role.");
    if (!canManageMember(ctx.role, target.role as Role, newRole)) throw new DomainError("You are not allowed to make that change.");
    if (target.role === "owner") {
      const [{ n }] = await db.select({ n: sql<number>`count(*)`.mapWith(Number) }).from(memberships).where(and(eq(memberships.orgId, ctx.org.id), eq(memberships.role, "owner")));
      if (n <= 1) throw new DomainError("An organization must keep at least one owner.");
    }
    await db.update(memberships).set({ role: newRole }).where(eq(memberships.id, target.id));
    await writeAudit(db, { orgId: ctx.org.id, userId: ctx.user.id, action: "team.role_changed", entityType: "membership", entityId: target.id, metadata: { from: target.role, to: newRole } });
    return withMsg("/app/team/members", "ok", "Role updated.");
  });
}

export async function removeMemberAction(fd: FormData): Promise<void> {
  const ctx = await requireContext("team.manage");
  await guard("/app/team/members", async () => {
    const [target] = await db.select().from(memberships).where(and(eq(memberships.id, str(fd, "membershipId")), eq(memberships.orgId, ctx.org.id))).limit(1);
    if (!target) throw new DomainError("Member not found");
    if (target.userId === ctx.user.id) throw new DomainError("You cannot remove yourself.");
    if (!canManageMember(ctx.role, target.role as Role, "viewer")) throw new DomainError("You are not allowed to remove this member.");
    await db.delete(memberships).where(eq(memberships.id, target.id));
    await writeAudit(db, { orgId: ctx.org.id, userId: ctx.user.id, action: "team.member_removed", entityType: "membership", entityId: target.id, metadata: { role: target.role } });
    return withMsg("/app/team/members", "ok", "Member removed.");
  });
}

/* ───────── JAI ───────── */
export async function jaiPlanAction(text: string): Promise<JaiResult> {
  const ctx = await requireContext();
  const clean = String(text ?? "").slice(0, 500).trim();
  if (!clean) return { status: "clarify", commandId: null, intent: "unknown", confidence: 0, language: "en", title: "Tell me what you need", lines: ["Type a command, e.g. “Create an invoice for Rajesh for 12,000”."] };
  try {
    return await jaiPlan(ctx, clean);
  } catch (e) {
    console.error("JAI plan failed", e);
    return { status: "error", commandId: null, intent: "unknown", confidence: 0, language: "en", title: "Something went wrong", lines: [userMessage(e)] };
  }
}
export async function jaiConfirmAction(commandId: string): Promise<JaiResult> {
  const ctx = await requireContext("jai.use");
  const r = await jaiConfirm(ctx, String(commandId));
  revalidatePath("/app", "layout");
  return r;
}
export async function jaiRejectAction(commandId: string): Promise<void> {
  const ctx = await requireContext("jai.use");
  await jaiReject(ctx, String(commandId));
}
export async function jaiFeedbackAction(commandId: string, feedback: "helpful" | "unhelpful" | "accepted"): Promise<void> {
  const ctx = await requireContext("jai.use");
  const f = z.enum(["helpful", "unhelpful", "accepted"]).parse(feedback);
  await jaiLearn(ctx, { commandId: String(commandId), feedbackType: f });
}
