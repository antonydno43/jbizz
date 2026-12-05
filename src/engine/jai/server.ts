import "server-only";
import { and, desc, eq, ilike, or, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { contacts, engineCommandHistory, engineFeedback, expenses, invoices, items, leads } from "@/db/schema";
import type { AppContext } from "@/server/auth/context";
import { addDays, previousRange, resolveRange, todayInTz } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { can } from "@/server/permissions/matrix";
import { DomainError, userMessage } from "@/server/domain/errors";
import { writeAudit } from "@/server/domain/audit";
import { calculateGst } from "@/server/domain/gst";
import { createInvoice, recordPayment, refreshOverdue } from "@/server/domain/invoices";
import { adjustStock } from "@/server/domain/inventory";
import { createContact, createLead, createTask, moveLeadStage } from "@/server/domain/crm";
import { dailyCollections, dashboardMetrics, demandByItem, receivablesAgeing, salesTotals, taxSummary } from "@/server/domain/reports";
import { INTENT_META, type IntentName, type Risk } from "./classifier";
import { composeBriefing } from "./briefing";
import { composeMessage, type Tone } from "./compose";
import { rankMatches } from "./fuzzy";
import { forecastDaily, fillDaily, paymentDelayRisk, scoreLead, suggestNextAction, suggestReorder } from "./insights";
import { MODEL_VERSION, parseCommand, type ParsedCommand } from "./parser";

export type JaiResult = {
  status: "info" | "proposal" | "clarify" | "denied" | "unsupported" | "executed" | "rejected" | "error";
  commandId: string | null;
  intent: string;
  confidence: number;
  language: string;
  title: string;
  lines: string[];
  table?: { head: string[]; rows: string[][] };
  link?: { href: string; label: string };
  risk?: Risk;
  suggestions?: string[];
};

const SUGGESTIONS = ["Create an invoice for Rajesh for 12,000", "Show me today's sales", "Which customers have pending payments?", "Add 50 units of product ABC", "Kal Rajesh ko follow-up bhejna hai"];

const payloadSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("create_invoice"), contactId: z.string().uuid(), amountMinor: z.number().int().positive().optional(), itemId: z.string().uuid().optional(), qty: z.number().int().positive().optional() }),
  z.object({ action: z.literal("record_payment"), invoiceId: z.string().uuid(), amountMinor: z.number().int().positive() }),
  z.object({ action: z.literal("add_contact"), name: z.string().min(1).max(120), email: z.string().email().optional(), phone: z.string().max(20).optional() }),
  z.object({ action: z.literal("add_lead"), contactName: z.string().min(1).max(120), valueMinor: z.number().int().min(0), email: z.string().email().optional(), phone: z.string().max(20).optional() }),
  z.object({ action: z.literal("move_lead_stage"), leadId: z.string().uuid(), stage: z.string().min(1) }),
  z.object({ action: z.literal("create_task"), title: z.string().min(1).max(200), dueOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), leadId: z.string().uuid().optional(), contactId: z.string().uuid().optional() }),
  z.object({ action: z.literal("add_stock"), itemId: z.string().uuid(), qty: z.number().int().positive() }),
  z.object({ action: z.literal("create_expense"), category: z.string().min(1).max(60), amountMinor: z.number().int().positive(), vendor: z.string().max(120).optional() }),
]);
type Payload = z.infer<typeof payloadSchema>;

type Base = Pick<JaiResult, "intent" | "confidence" | "language">;
const base = (p: ParsedCommand): Base => ({ intent: p.intent, confidence: p.confidence, language: p.language });

async function record(ctx: AppContext, p: ParsedCommand, status: string, proposal?: Record<string, unknown>, resultSummary?: string): Promise<string> {
  const [row] = await db
    .insert(engineCommandHistory)
    .values({ orgId: ctx.org.id, userId: ctx.user.id, text: p.text, language: p.language, intent: p.intent, confidence: p.confidence, status, proposal: proposal ?? null, resultSummary: resultSummary ?? null, modelVersion: MODEL_VERSION })
    .returning({ id: engineCommandHistory.id });
  return row.id;
}

/* ───── entity validation against the database (tenant-scoped) ───── */
async function findContact(orgId: string, query?: string) {
  if (!query) return { match: null, candidates: [] as { id: string; name: string; stateCode: string | null }[] };
  const rows = await db.select({ id: contacts.id, name: contacts.name, stateCode: contacts.stateCode }).from(contacts).where(eq(contacts.orgId, orgId)).limit(2000);
  const ranked = rankMatches(query, rows, (r) => r.name).filter((r) => r.score >= 0.8);
  if (!ranked.length) return { match: null, candidates: [] };
  const ambiguous = ranked.length > 1 && ranked[0].score < 1 && ranked[1].score >= ranked[0].score - 0.03;
  return { match: ambiguous ? null : ranked[0].item, candidates: ranked.slice(0, 4).map((r) => r.item) };
}
async function findItem(orgId: string, query?: string) {
  if (!query) return null;
  const [bySku] = await db.select().from(items).where(and(eq(items.orgId, orgId), eq(items.sku, query.toUpperCase()))).limit(1);
  if (bySku) return bySku;
  const rows = await db.select().from(items).where(eq(items.orgId, orgId)).limit(2000);
  const ranked = rankMatches(query, rows, (r) => r.name).filter((r) => r.score >= 0.85);
  return ranked[0]?.item ?? null;
}
async function findLead(orgId: string, query?: string) {
  if (!query) return null;
  const rows = await db.select().from(leads).where(eq(leads.orgId, orgId)).limit(2000);
  return rankMatches(query, rows, (r) => r.contactName).filter((r) => r.score >= 0.8)[0]?.item ?? null;
}

function clarify(p: ParsedCommand, question: string, extra?: string[]): JaiResult {
  return { status: "clarify", commandId: null, ...base(p), title: "I need a bit more information", lines: [question, ...(extra ?? [])] };
}

/**
 * Parser → classifier → entity validation → organization authorization → permission validation →
 * (confirmation) → execution through domain services → audit. This function covers the first
 * stages and returns either an info result or a confirmation proposal. Nothing is written here.
 */
export async function plan(ctx: AppContext, text: string): Promise<JaiResult> {
  const org = ctx.org;
  const today = todayInTz(org.timezone);
  const p = parseCommand(text, { today });
  const fmt = (n: number) => formatMoney(n, org.currency);
  const b = base(p);

  if (!can(ctx.role, "jai.use")) {
    return { status: "denied", commandId: await record(ctx, p, "denied"), ...b, title: "Not permitted", lines: ["Your role cannot use JAI actions. Ask an owner or admin to change your role."] };
  }
  if (p.intent === "unknown" || p.needsClarification) {
    const id = await record(ctx, p, "clarify");
    return { status: "clarify", commandId: id, ...b, title: "I didn't quite understand that", lines: ["Try rephrasing with what you want to do and for whom."], suggestions: SUGGESTIONS };
  }
  const intent: IntentName = p.intent;
  const meta = INTENT_META[intent];
  if (!can(ctx.role, meta.permission)) {
    return { status: "denied", commandId: await record(ctx, p, "denied"), ...b, title: "Not permitted", lines: [`Your role (${ctx.role}) does not have permission for: ${meta.label}.`] };
  }
  const e = p.entities;
  const finish = async (r: Omit<JaiResult, "commandId" | "intent" | "confidence" | "language">, status = "info"): Promise<JaiResult> => ({ ...r, ...b, commandId: await record(ctx, p, status, undefined, r.title) });
  const propose = async (payload: Payload, title: string, lines: string[]): Promise<JaiResult> => {
    const id = await record(ctx, p, "proposed", { payload, title, lines });
    return { status: "proposal", commandId: id, ...b, title, lines, risk: meta.risk };
  };

  switch (intent) {
    case "create_invoice": {
      const { match, candidates } = await findContact(org.id, e.personQuery);
      if (!e.personQuery) return clarify(p, "Which customer is this invoice for?");
      if (!match) return clarify(p, candidates.length ? "Which customer did you mean?" : `I couldn't find a customer matching "${e.personQuery}". Add them as a contact first.`, candidates.map((c) => c.name));
      const item = e.quantity && e.productQuery ? await findItem(org.id, e.productQuery) : null;
      if (!item && !e.amountMinor) return clarify(p, "What is the invoice amount? (e.g. “for 12,000”)");
      const lines = item
        ? [{ description: item.name, hsn: item.hsn, qty: e.quantity ?? 1, unitPriceMinor: item.priceMinor, gstRateBp: item.gstRateBp }]
        : [{ description: "Services", qty: 1, unitPriceMinor: e.amountMinor as number, gstRateBp: org.defaultGstBp }];
      const t = calculateGst({ lines, supplierStateCode: org.stateCode, placeOfSupplyStateCode: match.stateCode ?? org.stateCode });
      const summary = [
        `Customer: ${match.name}`,
        item ? `${e.quantity ?? 1} × ${item.name} @ ${fmt(item.priceMinor)}` : `Amount (before GST): ${fmt(t.taxableMinor)}`,
        `GST ${t.interState ? "(IGST)" : "(CGST+SGST)"}: ${fmt(t.taxMinor)}`,
        `Invoice total: ${fmt(t.totalMinor)} — created as a DRAFT with the next sequential number.`,
      ];
      if (e.sendRequested) summary.push("You asked to send it: sending requires a configured email/WhatsApp integration, so it will stay a draft for you to review and mark as sent.");
      return propose({ action: "create_invoice", contactId: match.id, amountMinor: item ? undefined : e.amountMinor, itemId: item?.id, qty: item ? (e.quantity ?? 1) : undefined }, "Create invoice", summary);
    }
    case "record_payment": {
      const { match, candidates } = await findContact(org.id, e.personQuery);
      if (!e.personQuery) return clarify(p, "Which customer paid?");
      if (!match) return clarify(p, candidates.length ? "Which customer did you mean?" : `No customer matches "${e.personQuery}".`, candidates.map((c) => c.name));
      if (!e.amountMinor) return clarify(p, "How much was received?");
      const [inv] = await db.select().from(invoices).where(and(eq(invoices.orgId, org.id), eq(invoices.contactId, match.id), sql`${invoices.status} in ('sent','partially_paid','overdue')`)).orderBy(invoices.dueDate).limit(1);
      if (!inv) return clarify(p, `${match.name} has no open invoices to apply a payment to.`);
      const out = inv.totalMinor - inv.paidMinor;
      if (e.amountMinor > out) return clarify(p, `${fmt(e.amountMinor)} is more than the outstanding ${fmt(out)} on ${inv.number}.`);
      return propose({ action: "record_payment", invoiceId: inv.id, amountMinor: e.amountMinor }, "Record payment", [`Customer: ${match.name}`, `Invoice: ${inv.number} (outstanding ${fmt(out)})`, `Payment received: ${fmt(e.amountMinor)} → invoice becomes ${e.amountMinor === out ? "PAID" : "PARTIALLY PAID"}`, "Method: other (record the bank/UPI reference on the invoice page if needed)."]);
    }
    case "add_contact": {
      if (!e.personQuery) return clarify(p, "What is the contact's name?");
      return propose({ action: "add_contact", name: e.personQuery, email: e.email, phone: e.phone }, "Add contact", [`Name: ${e.personQuery}`, ...(e.phone ? [`Phone: ${e.phone}`] : []), ...(e.email ? [`Email: ${e.email}`] : [])]);
    }
    case "add_lead": {
      if (!e.personQuery) return clarify(p, "Who is the lead?");
      return propose({ action: "add_lead", contactName: e.personQuery, valueMinor: e.amountMinor ?? 0, email: e.email, phone: e.phone }, "Add lead", [`Lead: ${e.personQuery}`, ...(e.amountMinor ? [`Expected value: ${fmt(e.amountMinor)}`] : []), "Source: JAI"]);
    }
    case "move_lead_stage": {
      const lead = await findLead(org.id, e.personQuery);
      if (!lead) return clarify(p, `I couldn't find a lead matching "${e.personQuery ?? ""}".`);
      if (!e.stage) return clarify(p, "Which stage should the lead move to? (qualification, contacted, interested, proposal, negotiation, converted, lost)");
      return propose({ action: "move_lead_stage", leadId: lead.id, stage: e.stage }, "Move lead stage", [`Lead: ${lead.contactName}`, `${lead.stage} → ${e.stage}`]);
    }
    case "schedule_followup":
    case "create_task": {
      const due = e.date ?? addDays(today, 1);
      const lead = await findLead(org.id, e.personQuery);
      const { match } = lead ? { match: null } : await findContact(org.id, e.personQuery);
      const m = /(?:task(?:\s+to|:)?|remind me to)\s+(.+)$/i.exec(p.text);
      const title = intent === "schedule_followup" ? `Follow up with ${lead?.contactName ?? match?.name ?? e.personQuery ?? "customer"}` : (m?.[1] ?? p.text).slice(0, 200);
      return propose({ action: "create_task", title, dueOn: due, leadId: lead?.id, contactId: match?.id }, intent === "schedule_followup" ? "Schedule follow-up" : "Create task", [`Task: ${title}`, `Due: ${due}`]);
    }
    case "add_stock": {
      const item = await findItem(org.id, e.productQuery);
      if (!e.productQuery) return clarify(p, "Which product? (mention the SKU, e.g. “product ABC”)");
      if (!item) return clarify(p, `I couldn't find a product matching "${e.productQuery}". Create it in Inventory first.`);
      if (!e.quantity) return clarify(p, "How many units?");
      return propose({ action: "add_stock", itemId: item.id, qty: e.quantity }, "Add stock", [`Item: ${item.sku} — ${item.name}`, `Quantity: +${e.quantity} (${item.stockQty} → ${item.stockQty + e.quantity})`, "Recorded as an audited stock adjustment."]);
    }
    case "create_expense": {
      if (!e.amountMinor) return clarify(p, "What is the expense amount?");
      const cat = /\bfor\s+([A-Za-z][A-Za-z ]{1,29})\s*[.?!]*$/i.exec(p.text)?.[1]?.trim() ?? "General";
      return propose({ action: "create_expense", category: cat, amountMinor: e.amountMinor }, "Create expense", [`Category: ${cat}`, `Amount: ${fmt(e.amountMinor)}`, "Status: pending approval."]);
    }
    case "check_stock": {
      const item = await findItem(org.id, e.productQuery);
      if (e.productQuery && !item) return finish({ status: "info", title: "Product not found", lines: [`No product matches "${e.productQuery}".`] });
      if (item) return finish({ status: "info", title: `${item.name} (${item.sku})`, lines: [`In stock: ${item.stockQty} ${item.unit}`, `Reorder level: ${item.reorderLevel}`, `Average cost: ${fmt(item.costMinor)}`], link: { href: `/app/inventory/items/${item.id}`, label: "Open item" } });
      const rows = await db.select().from(items).where(eq(items.orgId, org.id)).orderBy(items.stockQty).limit(10);
      return finish({ status: "info", title: "Stock levels (lowest first)", lines: rows.length ? [] : ["No items yet."], table: { head: ["SKU", "Item", "Qty"], rows: rows.map((r) => [r.sku, r.name, String(r.stockQty)]) }, link: { href: "/app/inventory/items", label: "All items" } });
    }
    case "show_report":
    case "summarize_day":
    case "analyze_revenue": {
      const range = e.range ?? (intent === "summarize_day" ? resolveRange("today", today, org.fyStartMonth) : resolveRange("this_month", today, org.fyStartMonth));
      if (intent === "show_report" && e.reportType === "tax") {
        const t = await taxSummary(org.id, range);
        return finish({ status: "info", title: `GST summary — ${range.label}`, lines: [`Taxable value: ${fmt(t.totals.taxable)}`, `CGST ${fmt(t.totals.cgst)} · SGST ${fmt(t.totals.sgst)} · IGST ${fmt(t.totals.igst)}`, `${t.totals.n} invoice(s)`], link: { href: "/app/sales/tax-summary", label: "Open tax summary" } });
      }
      if (intent === "show_report" && e.reportType === "expenses") {
        const [r] = await db.select({ v: sql<number>`coalesce(sum(${expenses.amountMinor}),0)`.mapWith(Number), n: sql<number>`count(*)`.mapWith(Number) }).from(expenses).where(and(eq(expenses.orgId, org.id), sql`${expenses.expenseDate} between ${range.from} and ${range.to}`));
        return finish({ status: "info", title: `Expenses — ${range.label}`, lines: [`Total: ${fmt(r.v)} across ${r.n} expense(s)`], link: { href: "/app/sales/expenses", label: "Open expenses" } });
      }
      const m = await dashboardMetrics(org.id, range, today);
      const lines = composeBriefing({ rangeLabel: range.label, salesMinor: m.sales.total, prevSalesMinor: m.prevSales.total, collectedMinor: m.collectedMinor, pendingMinor: m.pendingMinor, overdueMinor: m.overdueMinor, overdueCount: m.overdueCount, newLeads: m.newLeads, lowStockCount: m.lowStock.length, openTasks: m.upcoming.length }, fmt);
      const title = intent === "summarize_day" ? "Your day at a glance" : intent === "analyze_revenue" ? `Revenue analysis — ${range.label}` : `Sales — ${range.label}`;
      if (intent === "analyze_revenue" && m.topCustomers[0]) lines.push(`Top customer: ${m.topCustomers[0].name} (${fmt(m.topCustomers[0].v)}). Compared with ${previousRange(range).from} → ${previousRange(range).to}.`);
      return finish({ status: "info", title, lines, link: { href: "/app/reports/sales", label: "Open sales report" } });
    }
    case "forecast_cash_flow": {
      const hist = await dailyCollections(org.id, addDays(today, -60), today);
      const f = forecastDaily(fillDaily(hist.map((h) => ({ date: h.date, value: h.value })), addDays(today, -60), today), 30);
      const ag = await receivablesAgeing(org.id, today);
      const out = ag.reduce((a, r) => a + r.outstandingMinor, 0);
      return finish({ status: "info", title: "Cash-flow forecast (estimate)", lines: [`Estimated collections over the next 30 days: ${fmt(f.total)}`, `Outstanding receivables today: ${fmt(out)}`, `Method: ${f.method}. Confidence: ${f.confidence}.`, f.disclaimer], link: { href: "/app/jai/forecasts", label: "Open forecasts" } });
    }
    case "identify_overdue_payments":
    case "send_reminder": {
      await refreshOverdue(org.id, today);
      const ag = (await receivablesAgeing(org.id, today)).filter((r) => r.daysOverdue > 0);
      const table = { head: ["Customer", "Invoice", "Outstanding", "Days late", "Delay risk"], rows: ag.slice(0, 15).map((r) => [r.customer, r.number, fmt(r.outstandingMinor), String(r.daysOverdue), `${Math.round(paymentDelayRisk({ daysOverdue: r.daysOverdue, outstandingMinor: r.outstandingMinor, historicalLateRate: 0 }) * 100)}%`]) };
      const lines = ag.length ? [`${ag.length} overdue invoice(s), ${fmt(ag.reduce((a, r) => a + r.outstandingMinor, 0))} outstanding. Delay risk is an estimate from age and amount.`] : ["No overdue invoices. 🎉"];
      if (intent === "send_reminder") lines.push(INTENT_META.send_reminder.note ?? "", "Ask JAI “write a payment reminder message for <customer>” to get a draft you can copy.");
      return finish({ status: intent === "send_reminder" ? "unsupported" : "info", title: intent === "send_reminder" ? "Reminders can't be sent automatically yet" : "Overdue payments", lines, table: ag.length ? table : undefined, link: { href: "/app/reports/receivables", label: "Receivables ageing" } });
    }
    case "find_customer": {
      const { candidates } = await findContact(org.id, e.personQuery);
      if (!candidates.length) return finish({ status: "info", title: "No match", lines: [`No customer matches "${e.personQuery ?? ""}".`] });
      const rows = await db.select().from(contacts).where(and(eq(contacts.orgId, org.id), sql`${contacts.id} in (${sql.join(candidates.map((c) => sql`${c.id}`), sql`, `)})`));
      return finish({ status: "info", title: "Matching customers", lines: [], table: { head: ["Name", "Phone", "Email"], rows: rows.map((r) => [r.name, r.phone ?? "—", r.email ?? "—"]) } });
    }
    case "find_invoice": {
      const q = e.personQuery;
      const num = /(\d{2,})/.exec(p.text)?.[1];
      const conds = [num ? ilike(invoices.number, `%${num}%`) : undefined, q ? ilike(contacts.name, `%${q}%`) : undefined].filter((c) => c !== undefined);
      if (!conds.length) return clarify(p, "Which invoice? Give a number or a customer name.");
      const rows = await db.select({ i: invoices, name: contacts.name }).from(invoices).innerJoin(contacts, eq(contacts.id, invoices.contactId)).where(and(eq(invoices.orgId, org.id), or(...conds))).orderBy(desc(invoices.createdAt)).limit(8);
      return finish({ status: "info", title: "Matching invoices", lines: rows.length ? [] : ["No invoices found."], table: { head: ["Number", "Customer", "Total", "Status"], rows: rows.map((r) => [r.i.number, r.name, fmt(r.i.totalMinor), r.i.status]) } });
    }
    case "summarize_customer": {
      const { match } = await findContact(org.id, e.personQuery);
      if (!match) return clarify(p, `Which customer? I couldn't uniquely match "${e.personQuery ?? ""}".`);
      const [s] = await db.select({ n: sql<number>`count(*)`.mapWith(Number), total: sql<number>`coalesce(sum(${invoices.totalMinor}) filter (where ${invoices.status} <> 'void'),0)`.mapWith(Number), paid: sql<number>`coalesce(sum(${invoices.paidMinor}),0)`.mapWith(Number), over: sql<number>`count(*) filter (where ${invoices.status} = 'overdue')`.mapWith(Number) }).from(invoices).where(and(eq(invoices.orgId, org.id), eq(invoices.contactId, match.id)));
      return finish({ status: "info", title: `Customer summary — ${match.name}`, lines: [`${s.n} invoice(s), billed ${fmt(s.total)}, paid ${fmt(s.paid)}, outstanding ${fmt(s.total - s.paid)}.`, s.over ? `${s.over} invoice(s) overdue.` : "Nothing overdue."] });
    }
    case "summarize_lead": {
      const lead = await findLead(org.id, e.personQuery);
      if (!lead) return clarify(p, `I couldn't find a lead matching "${e.personQuery ?? ""}".`);
      const days = Math.max(0, Math.round((Date.now() - lead.updatedAt.getTime()) / 86400000));
      const sc = scoreLead({ stage: lead.stage, valueMinor: lead.valueMinor, hasEmail: !!lead.email, hasPhone: !!lead.phone, source: lead.source, daysSinceActivity: days });
      return finish({ status: "info", title: `Lead summary — ${lead.contactName}`, lines: [`Stage: ${lead.stage} · Score ${sc.score}/100 (${sc.reasons.join("; ")})`, `Value: ${fmt(lead.valueMinor)} · Source: ${lead.source}`, `Suggested next action: ${suggestNextAction(lead.stage, days)}`], link: { href: `/app/crm/leads/${lead.id}`, label: "Open lead" } });
    }
    case "suggest_reorder": {
      const dem = await demandByItem(org.id, addDays(today, -60), today);
      const all = await db.select().from(items).where(eq(items.orgId, org.id)).limit(1000);
      const rows = all.flatMap((it) => {
        const avg = (dem.find((d) => d.itemId === it.id)?.qty ?? 0) / 60;
        const r = suggestReorder({ stockQty: it.stockQty, reorderLevel: it.reorderLevel, avgDailyDemand: avg, demandStdDev: Math.sqrt(avg), leadTimeDays: it.leadTimeDays });
        return r.shouldReorder ? [[it.sku, it.name, String(it.stockQty), String(r.reorderPoint), String(r.suggestedQty)]] : [];
      });
      return finish({ status: "info", title: "Reorder suggestions (estimate)", lines: rows.length ? ["Demand = last 60 days of invoiced quantity; safety stock assumes Poisson-like demand (σ≈√mean), 95% service level."] : ["Nothing needs reordering right now."], table: rows.length ? { head: ["SKU", "Item", "On hand", "Reorder point", "Suggested qty"], rows } : undefined, link: { href: "/app/inventory/reorder", label: "Open reorder page" } });
    }
    case "generate_message": {
      const { match } = await findContact(org.id, e.personQuery);
      if (!match) return clarify(p, `Which customer is the message for? I couldn't match "${e.personQuery ?? ""}".`);
      const [inv] = await db.select().from(invoices).where(and(eq(invoices.orgId, org.id), eq(invoices.contactId, match.id), sql`${invoices.status} in ('sent','partially_paid','overdue')`)).orderBy(invoices.dueDate).limit(1);
      const tone = (["firm", "formal", "friendly", "polite", "professional"].find((t) => p.text.toLowerCase().includes(t)) ?? "professional") as Tone;
      const msg = composeMessage({ kind: inv ? "payment_reminder" : "followup", tone, language: p.language === "hi" ? "hi" : "en", customerName: match.name, businessName: org.name, invoiceNumber: inv?.number, amountText: inv ? fmt(inv.totalMinor - inv.paidMinor) : undefined, dueDate: inv?.dueDate, daysOverdue: inv ? Math.max(0, Math.round((new Date(today).getTime() - new Date(inv.dueDate).getTime()) / 86400000)) : 0 });
      return finish({ status: "info", title: `Draft message for ${match.name}`, lines: [msg, "", "This is a draft only. JAI never sends messages without your approval and a configured channel."] });
    }
    default:
      return finish({ status: "unsupported", title: meta.label, lines: [meta.note ?? "This action is recognised but not available in this release."] });
  }
}

async function execute(ctx: AppContext, payload: Payload): Promise<string> {
  const actor = { orgId: ctx.org.id, userId: ctx.user.id };
  const today = todayInTz(ctx.org.timezone);
  switch (payload.action) {
    case "create_invoice": {
      const lines = payload.itemId ? [{ itemId: payload.itemId, qty: payload.qty ?? 1 }] : [{ description: "Services", qty: 1, unitPriceMinor: payload.amountMinor ?? 0 }];
      const r = await createInvoice(actor, { contactId: payload.contactId, issueDate: today, dueDate: addDays(today, 30), lines });
      return `Draft invoice ${r.number} created (${formatMoney(r.totalMinor, ctx.org.currency)}).`;
    }
    case "record_payment": {
      const r = await recordPayment(actor, { invoiceId: payload.invoiceId, amountMinor: payload.amountMinor, method: "other", receivedOn: today });
      return `Payment recorded. Invoice is now ${r.status.replace("_", " ")}.`;
    }
    case "add_contact":
      await createContact(actor, { name: payload.name, email: payload.email, phone: payload.phone });
      return `Contact ${payload.name} added.`;
    case "add_lead":
      await createLead(actor, { title: `Lead: ${payload.contactName}`, contactName: payload.contactName, email: payload.email, phone: payload.phone, source: "jai", valueMinor: payload.valueMinor });
      return `Lead ${payload.contactName} added.`;
    case "move_lead_stage":
      await moveLeadStage(actor, payload.leadId, payload.stage);
      return `Lead moved to ${payload.stage}.`;
    case "create_task":
      await createTask(actor, { title: payload.title, dueOn: payload.dueOn, leadId: payload.leadId, contactId: payload.contactId });
      return `Task created${payload.dueOn ? ` for ${payload.dueOn}` : ""}.`;
    case "add_stock": {
      const r = await adjustStock(actor, { itemId: payload.itemId, qtyDelta: payload.qty, reason: "adjustment", note: "Added via JAI" });
      return `Stock updated. New quantity: ${r.newQty}.`;
    }
    case "create_expense": {
      const [row] = await db.insert(expenses).values({ orgId: ctx.org.id, category: payload.category, vendor: payload.vendor ?? null, amountMinor: payload.amountMinor, expenseDate: today, createdBy: ctx.user.id }).returning({ id: expenses.id });
      await writeAudit(db, { orgId: ctx.org.id, userId: ctx.user.id, action: "expense.created", entityType: "expense", entityId: row.id, metadata: { via: "jai", amountMinor: payload.amountMinor } });
      return "Expense recorded (pending approval).";
    }
  }
}

/** Confirmation step. Re-validates the stored payload and re-checks permission before executing. */
export async function confirm(ctx: AppContext, commandId: string): Promise<JaiResult> {
  const [row] = await db.select().from(engineCommandHistory).where(and(eq(engineCommandHistory.id, commandId), eq(engineCommandHistory.orgId, ctx.org.id), eq(engineCommandHistory.userId, ctx.user.id))).limit(1);
  const baseRes = { commandId, intent: row?.intent ?? "unknown", confidence: row?.confidence ?? 0, language: row?.language ?? "en" };
  if (!row || row.status !== "proposed") return { status: "error", ...baseRes, title: "Nothing to confirm", lines: ["This proposal was already handled or does not exist."] };
  const meta = INTENT_META[row.intent as IntentName];
  if (!meta || !can(ctx.role, meta.permission) || !can(ctx.role, "jai.use")) return { status: "denied", ...baseRes, title: "Not permitted", lines: ["Your role no longer allows this action."] };
  const parsed = payloadSchema.safeParse((row.proposal as { payload?: unknown } | null)?.payload);
  if (!parsed.success) return { status: "error", ...baseRes, title: "Invalid proposal", lines: ["The stored proposal failed validation."] };
  // Claim the proposal atomically so a double-click or replay cannot execute twice.
  const claimed = await db.update(engineCommandHistory).set({ status: "executing" }).where(and(eq(engineCommandHistory.id, commandId), eq(engineCommandHistory.status, "proposed"))).returning({ id: engineCommandHistory.id });
  if (!claimed.length) return { status: "error", ...baseRes, title: "Already processed", lines: ["This action is already being executed."] };
  try {
    const summary = await execute(ctx, parsed.data);
    await db.update(engineCommandHistory).set({ status: "executed", resultSummary: summary }).where(eq(engineCommandHistory.id, commandId));
    await writeAudit(db, { orgId: ctx.org.id, userId: ctx.user.id, action: "jai.executed", entityType: "engine_command", entityId: commandId, metadata: { intent: row.intent } });
    return { status: "executed", ...baseRes, title: "Done", lines: [summary], risk: meta.risk };
  } catch (err) {
    const msg = userMessage(err);
    if (!(err instanceof DomainError)) console.error("JAI execution failed", err);
    await db.update(engineCommandHistory).set({ status: "failed", resultSummary: msg }).where(eq(engineCommandHistory.id, commandId));
    return { status: "error", ...baseRes, title: "Couldn't complete that", lines: [msg] };
  }
}

export async function reject(ctx: AppContext, commandId: string): Promise<void> {
  const updated = await db.update(engineCommandHistory).set({ status: "rejected" }).where(and(eq(engineCommandHistory.id, commandId), eq(engineCommandHistory.orgId, ctx.org.id), eq(engineCommandHistory.userId, ctx.user.id), eq(engineCommandHistory.status, "proposed"))).returning();
  if (updated[0]) await learn(ctx, { commandId, feedbackType: "rejected" });
}

/** Learning loop: stores tenant-scoped feedback. Weights are never shared across organizations. */
export async function learn(ctx: AppContext, input: { commandId: string; feedbackType: "accepted" | "edited" | "rejected" | "helpful" | "unhelpful"; editedText?: string }): Promise<void> {
  const [cmd] = await db.select().from(engineCommandHistory).where(and(eq(engineCommandHistory.id, input.commandId), eq(engineCommandHistory.orgId, ctx.org.id))).limit(1);
  if (!cmd) throw new DomainError("Command not found");
  await db.insert(engineFeedback).values({ orgId: ctx.org.id, userId: ctx.user.id, commandId: cmd.id, originalText: cmd.text, predictedIntent: cmd.intent, feedbackType: input.feedbackType, editedText: input.editedText?.slice(0, 500) ?? null, modelVersion: cmd.modelVersion });
}

export const jai = { parse: parseCommand, plan, confirm, reject, learn, modelVersion: MODEL_VERSION };
