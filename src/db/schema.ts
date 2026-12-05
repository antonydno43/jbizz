import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  real,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

const id = () => uuid("id").primaryKey().defaultRandom();
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const money = (name: string) => bigint(name, { mode: "number" }).notNull().default(0);

/* ───────────── Identity ───────────── */
export const users = pgTable("users", {
  id: id(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  name: text("name").notNull(),
  createdAt: createdAt(),
});

export const sessions = pgTable(
  "sessions",
  {
    id: id(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull().unique(),
    userAgent: text("user_agent"),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("sessions_user_idx").on(t.userId)],
);

export const loginEvents = pgTable(
  "login_events",
  {
    id: id(),
    email: text("email"),
    ip: text("ip"),
    kind: text("kind").notNull(), // sign_in | sign_up
    success: boolean("success").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("login_events_email_idx").on(t.email, t.createdAt), index("login_events_ip_idx").on(t.ip, t.createdAt)],
);

export const organizations = pgTable("organizations", {
  id: id(),
  name: text("name").notNull(),
  gstin: text("gstin"),
  stateCode: text("state_code").notNull().default("27"),
  address: text("address"),
  currency: text("currency").notNull().default("INR"),
  timezone: text("timezone").notNull().default("Asia/Kolkata"),
  fyStartMonth: integer("fy_start_month").notNull().default(4),
  defaultGstBp: integer("default_gst_bp").notNull().default(1800),
  invoicePrefix: text("invoice_prefix").notNull().default("INV"),
  autoDeductStock: boolean("auto_deduct_stock").notNull().default(false),
  allowNegativeStock: boolean("allow_negative_stock").notNull().default(false),
  plan: text("plan").notNull().default("free"),
  createdAt: createdAt(),
});

export const memberships = pgTable(
  "memberships",
  {
    id: id(),
    orgId: uuid("org_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    role: text("role").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("memberships_org_user_uq").on(t.orgId, t.userId),
    index("memberships_user_idx").on(t.userId),
    check("memberships_role_ck", sql`${t.role} in ('owner','admin','accountant','sales','staff','viewer')`),
  ],
);

export const invitations = pgTable(
  "invitations",
  {
    id: id(),
    orgId: uuid("org_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
    email: text("email").notNull(),
    role: text("role").notNull(),
    tokenHash: text("token_hash").notNull().unique(),
    invitedBy: uuid("invited_by").notNull().references(() => users.id),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    acceptedAt: timestamp("accepted_at", { withTimezone: true }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("invitations_org_idx").on(t.orgId), check("invitations_role_ck", sql`${t.role} in ('admin','accountant','sales','staff','viewer')`)],
);

/* ───────────── CRM ───────────── */
export const contacts = pgTable(
  "contacts",
  {
    id: id(),
    orgId: uuid("org_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    email: text("email"),
    phone: text("phone"),
    companyName: text("company_name"),
    gstin: text("gstin"),
    stateCode: text("state_code"),
    notes: text("notes"),
    createdAt: createdAt(),
  },
  (t) => [index("contacts_org_name_idx").on(t.orgId, t.name), index("contacts_org_email_idx").on(t.orgId, t.email)],
);

export const LEAD_STAGES = ["new", "qualification", "contacted", "interested", "proposal", "negotiation", "converted", "lost"] as const;
export type LeadStage = (typeof LEAD_STAGES)[number];

export const leads = pgTable(
  "leads",
  {
    id: id(),
    orgId: uuid("org_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    contactName: text("contact_name").notNull(),
    email: text("email"),
    phone: text("phone"),
    source: text("source").notNull().default("manual"),
    stage: text("stage").notNull().default("new"),
    score: integer("score").notNull().default(0),
    valueMinor: money("value_minor"),
    nextFollowUpOn: date("next_follow_up_on", { mode: "string" }),
    contactId: uuid("contact_id").references(() => contacts.id, { onDelete: "set null" }),
    notes: text("notes"),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("leads_org_stage_idx").on(t.orgId, t.stage),
    check("leads_stage_ck", sql`${t.stage} in ('new','qualification','contacted','interested','proposal','negotiation','converted','lost')`),
  ],
);

export const tasks = pgTable(
  "tasks",
  {
    id: id(),
    orgId: uuid("org_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    dueOn: date("due_on", { mode: "string" }),
    done: boolean("done").notNull().default(false),
    leadId: uuid("lead_id").references(() => leads.id, { onDelete: "set null" }),
    contactId: uuid("contact_id").references(() => contacts.id, { onDelete: "set null" }),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [index("tasks_org_due_idx").on(t.orgId, t.done, t.dueOn)],
);

/* ───────────── Inventory ───────────── */
export const items = pgTable(
  "items",
  {
    id: id(),
    orgId: uuid("org_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
    sku: text("sku").notNull(),
    name: text("name").notNull(),
    hsn: text("hsn"),
    unit: text("unit").notNull().default("pcs"),
    priceMinor: money("price_minor"),
    costMinor: money("cost_minor"), // weighted-average cost
    gstRateBp: integer("gst_rate_bp").notNull().default(1800),
    reorderLevel: integer("reorder_level").notNull().default(0),
    leadTimeDays: integer("lead_time_days").notNull().default(7),
    stockQty: integer("stock_qty").notNull().default(0), // cache of SUM(stock_movements.qty_delta)
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("items_org_sku_uq").on(t.orgId, t.sku), index("items_org_name_idx").on(t.orgId, t.name)],
);

/** Append-only ledger: the source of truth for stock. Rows are never updated or deleted. */
export const stockMovements = pgTable(
  "stock_movements",
  {
    id: id(),
    orgId: uuid("org_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
    itemId: uuid("item_id").notNull().references(() => items.id, { onDelete: "restrict" }),
    qtyDelta: integer("qty_delta").notNull(),
    unitCostMinor: bigint("unit_cost_minor", { mode: "number" }),
    reason: text("reason").notNull(), // purchase | sale | adjustment | opening | transfer
    refType: text("ref_type"),
    refId: uuid("ref_id"),
    note: text("note"),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [index("stock_movements_org_item_idx").on(t.orgId, t.itemId, t.createdAt), check("stock_movements_nonzero_ck", sql`${t.qtyDelta} <> 0`)],
);

/* ───────────── Sales ───────────── */
export const invoiceCounters = pgTable(
  "invoice_counters",
  {
    orgId: uuid("org_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
    fy: text("fy").notNull(),
    lastNumber: integer("last_number").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.orgId, t.fy] })],
);

export const invoices = pgTable(
  "invoices",
  {
    id: id(),
    orgId: uuid("org_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
    number: text("number").notNull(),
    contactId: uuid("contact_id").notNull().references(() => contacts.id, { onDelete: "restrict" }),
    status: text("status").notNull().default("draft"),
    issueDate: date("issue_date", { mode: "string" }).notNull(),
    dueDate: date("due_date", { mode: "string" }).notNull(),
    placeOfSupply: text("place_of_supply").notNull(),
    reverseCharge: boolean("reverse_charge").notNull().default(false),
    subtotalMinor: money("subtotal_minor"),
    discountMinor: money("discount_minor"),
    taxableMinor: money("taxable_minor"),
    cgstMinor: money("cgst_minor"),
    sgstMinor: money("sgst_minor"),
    igstMinor: money("igst_minor"),
    roundOffMinor: bigint("round_off_minor", { mode: "number" }).notNull().default(0),
    totalMinor: money("total_minor"),
    paidMinor: money("paid_minor"),
    notes: text("notes"),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("invoices_org_number_uq").on(t.orgId, t.number),
    index("invoices_org_status_idx").on(t.orgId, t.status, t.dueDate),
    index("invoices_org_issue_idx").on(t.orgId, t.issueDate),
    index("invoices_org_contact_idx").on(t.orgId, t.contactId),
    check("invoices_status_ck", sql`${t.status} in ('draft','sent','partially_paid','paid','overdue','void')`),
    check("invoices_amounts_ck", sql`${t.paidMinor} >= 0 and ${t.paidMinor} <= ${t.totalMinor} and ${t.totalMinor} >= 0`),
  ],
);

export const invoiceItems = pgTable(
  "invoice_items",
  {
    id: id(),
    orgId: uuid("org_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
    invoiceId: uuid("invoice_id").notNull().references(() => invoices.id, { onDelete: "cascade" }),
    itemId: uuid("item_id").references(() => items.id, { onDelete: "set null" }),
    description: text("description").notNull(),
    hsn: text("hsn"),
    qty: integer("qty").notNull(),
    unitPriceMinor: money("unit_price_minor"),
    discountMinor: money("discount_minor"),
    gstRateBp: integer("gst_rate_bp").notNull(),
    taxableMinor: money("taxable_minor"),
    cgstMinor: money("cgst_minor"),
    sgstMinor: money("sgst_minor"),
    igstMinor: money("igst_minor"),
    totalMinor: money("total_minor"),
  },
  (t) => [index("invoice_items_invoice_idx").on(t.orgId, t.invoiceId)],
);

export const payments = pgTable(
  "payments",
  {
    id: id(),
    orgId: uuid("org_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
    invoiceId: uuid("invoice_id").notNull().references(() => invoices.id, { onDelete: "restrict" }),
    amountMinor: bigint("amount_minor", { mode: "number" }).notNull(),
    method: text("method").notNull(),
    reference: text("reference"),
    receivedOn: date("received_on", { mode: "string" }).notNull(),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("payments_org_reference_uq").on(t.orgId, t.reference),
    index("payments_org_received_idx").on(t.orgId, t.receivedOn),
    check("payments_amount_ck", sql`${t.amountMinor} > 0`),
  ],
);

export const expenses = pgTable(
  "expenses",
  {
    id: id(),
    orgId: uuid("org_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
    category: text("category").notNull(),
    vendor: text("vendor"),
    description: text("description"),
    amountMinor: bigint("amount_minor", { mode: "number" }).notNull(),
    taxMinor: money("tax_minor"),
    paymentMethod: text("payment_method").notNull().default("cash"),
    status: text("status").notNull().default("pending"),
    expenseDate: date("expense_date", { mode: "string" }).notNull(),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [
    index("expenses_org_date_idx").on(t.orgId, t.expenseDate),
    check("expenses_status_ck", sql`${t.status} in ('pending','approved','rejected')`),
    check("expenses_amount_ck", sql`${t.amountMinor} > 0`),
  ],
);

/* ───────────── Audit & JAI ───────────── */
export const auditLogs = pgTable(
  "audit_logs",
  {
    id: id(),
    orgId: uuid("org_id").references(() => organizations.id, { onDelete: "cascade" }),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    action: text("action").notNull(),
    entityType: text("entity_type"),
    entityId: text("entity_id"),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: createdAt(),
  },
  (t) => [index("audit_logs_org_created_idx").on(t.orgId, t.createdAt)],
);

export const engineCommandHistory = pgTable(
  "engine_command_history",
  {
    id: id(),
    orgId: uuid("org_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    text: text("text").notNull(),
    language: text("language").notNull().default("en"),
    intent: text("intent").notNull(),
    confidence: real("confidence").notNull(),
    status: text("status").notNull(), // proposed | executed | rejected | clarify | denied | info | failed
    proposal: jsonb("proposal").$type<Record<string, unknown>>(),
    resultSummary: text("result_summary"),
    modelVersion: text("model_version").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("engine_history_org_idx").on(t.orgId, t.createdAt)],
);

export const engineFeedback = pgTable(
  "engine_feedback",
  {
    id: id(),
    orgId: uuid("org_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    commandId: uuid("command_id").references(() => engineCommandHistory.id, { onDelete: "set null" }),
    originalText: text("original_text").notNull(),
    predictedIntent: text("predicted_intent").notNull(),
    feedbackType: text("feedback_type").notNull(), // accepted | edited | rejected | helpful | unhelpful
    editedText: text("edited_text"),
    modelVersion: text("model_version").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("engine_feedback_org_idx").on(t.orgId, t.createdAt)],
);
