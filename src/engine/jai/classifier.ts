/**
 * Deterministic intent classifier: weighted feature rules over canonical tokens
 * (after Hindi/Hinglish normalisation). Produces a calibrated-ish confidence from score strength and margin.
 */
import type { Permission } from "@/server/permissions/matrix";

export const INTENTS = [
  "create_invoice", "create_quote", "record_payment", "add_contact", "add_lead", "move_lead_stage", "schedule_followup", "send_reminder",
  "check_stock", "add_stock", "create_expense", "show_report", "summarize_day", "find_customer", "find_invoice", "identify_overdue_payments",
  "analyze_revenue", "forecast_cash_flow", "suggest_reorder", "summarize_customer", "summarize_lead", "generate_message", "create_task",
] as const;
export type IntentName = (typeof INTENTS)[number];
export type Risk = "read" | "write" | "financial" | "message";

export const INTENT_META: Record<IntentName, { permission: Permission; risk: Risk; executable: boolean; label: string; note?: string }> = {
  create_invoice: { permission: "sales.write", risk: "financial", executable: true, label: "Create invoice" },
  create_quote: { permission: "sales.write", risk: "financial", executable: false, label: "Create quote", note: "The quotes module is not part of this release yet." },
  record_payment: { permission: "payments.write", risk: "financial", executable: true, label: "Record payment" },
  add_contact: { permission: "crm.write", risk: "write", executable: true, label: "Add contact" },
  add_lead: { permission: "crm.write", risk: "write", executable: true, label: "Add lead" },
  move_lead_stage: { permission: "crm.write", risk: "write", executable: true, label: "Move lead stage" },
  schedule_followup: { permission: "crm.write", risk: "write", executable: true, label: "Schedule follow-up" },
  send_reminder: { permission: "sales.read", risk: "message", executable: false, label: "Send reminder", note: "Sending messages requires a configured WhatsApp/Email integration. JAI can list who is overdue and draft the message." },
  check_stock: { permission: "inventory.read", risk: "read", executable: true, label: "Check stock" },
  add_stock: { permission: "inventory.write", risk: "write", executable: true, label: "Add stock" },
  create_expense: { permission: "expenses.write", risk: "financial", executable: true, label: "Create expense" },
  show_report: { permission: "reports.read", risk: "read", executable: true, label: "Show report" },
  summarize_day: { permission: "dashboard.read", risk: "read", executable: true, label: "Summarize day" },
  find_customer: { permission: "crm.read", risk: "read", executable: true, label: "Find customer" },
  find_invoice: { permission: "sales.read", risk: "read", executable: true, label: "Find invoice" },
  identify_overdue_payments: { permission: "sales.read", risk: "read", executable: true, label: "Overdue payments" },
  analyze_revenue: { permission: "reports.read", risk: "read", executable: true, label: "Analyze revenue" },
  forecast_cash_flow: { permission: "reports.read", risk: "read", executable: true, label: "Forecast cash flow" },
  suggest_reorder: { permission: "inventory.read", risk: "read", executable: true, label: "Suggest reorder" },
  summarize_customer: { permission: "crm.read", risk: "read", executable: true, label: "Summarize customer" },
  summarize_lead: { permission: "crm.read", risk: "read", executable: true, label: "Summarize lead" },
  generate_message: { permission: "sales.read", risk: "read", executable: true, label: "Draft message" },
  create_task: { permission: "crm.write", risk: "write", executable: true, label: "Create task" },
};

type Rule = [RegExp, number];
const U = "units?|qty|quantity|pcs|pieces";
const RULES: Record<IntentName, Rule[]> = {
  create_invoice: [
    [/\b(create|make|generate|raise|prepare|new)\b.{0,40}\binvoices?\b/, 4.5],
    [/\binvoices?\b.{0,30}\b(create|make|generate|raise|prepare)\b/, 4.5],
    [/\binvoices?\b/, 1.5],
    [/\binvoices?\b.{0,40}\bfor\b/, 1],
  ],
  create_quote: [
    [/\bquot(e|es|ation|ations)\b/, 3.5],
    [/\b(create|make|generate|prepare|new)\b.{0,30}\bquot/, 2],
  ],
  record_payment: [
    [/\b(record|received|receive|got|collected|collect|mark)\b.{0,40}\b(payment|paid)\b/, 4.5],
    [/\bpayment\b.{0,30}\b(received|from|came)\b/, 3.5],
    [/\b(received|got|collected)\b.{0,30}\bfrom\b/, 3.5],
    [/\bpaid\b/, 3],
    [/\breceived\b/, 1.5],
  ],
  add_contact: [
    [/\b(add|create|new|save|register)\b.{0,25}\b(contact|customer|client)s?\b/, 4.5],
    [/\b(contact|customer|client)\b.{0,20}\b(add|create|save)\b/, 3.5],
    [/\bcontact\b/, 1],
  ],
  add_lead: [
    [/\b(add|create|new|capture|log)\b.{0,25}\blead\b/, 4.5],
    [/\blead\b.{0,20}\b(add|create)\b/, 3.5],
    [/\blead\b/, 1.5],
  ],
  move_lead_stage: [
    [/\b(move|change|shift|advance|mark|update)\b.{0,40}\b(lead|stage|pipeline)\b/, 5],
    [/\b(lead|stage)\b.{0,40}\b(move|change|shift|advance)\b/, 4.5],
    [/\b(stage|pipeline)\b/, 2],
    [/\bto\b.{0,20}\b(qualification|contacted|interested|proposal|negotiation|converted|lost|won)\b/, 2],
  ],
  schedule_followup: [
    [/\bfollowup\b/, 5],
    [/\b(schedule|set|plan)\b.{0,25}\b(call|meeting|visit)\b/, 3],
  ],
  send_reminder: [
    [/\b(remind|reminder|reminders|nudge|chase)\b/, 5],
    [/\bremind\w*\b.{0,50}\b(overdue|pending|unpaid|due|dues)\b/, 3],
    [/\bremind me\b/, -3],
  ],
  check_stock: [
    [/\b(check|show|how|what|see|available|view)\b.{0,30}\b(stock|inventory)\b/, 4.5],
    [/\bstock\b.{0,20}\b(how|level|left|available|remaining|status|check|show)\b/, 4],
    [/\bstock\b/, 1.5],
  ],
  add_stock: [
    [new RegExp(`\\b(add|increase|received|receive|purchase|bought)\\b.{0,40}\\b(${U}|stock)\\b`), 4.5],
    [new RegExp(`\\b(${U})\\b.{0,25}\\b(add|increase|received)\\b`), 4.5],
    [new RegExp(`\\b\\d+\\b.{0,12}\\b(${U})\\b`), 3],
  ],
  create_expense: [
    [/\b(add|create|record|log|new|enter)\b.{0,25}\bexpenses?\b/, 5],
    [/\bexpenses?\b.{0,20}\b(add|create|record|log|enter)\b/, 5],
    [/\bexpenses?\b/, 2],
    [/\b(spent|paid for)\b/, 1.5],
  ],
  show_report: [
    [/\b(show|view|open|get|give|generate|download|export|see)\b.{0,25}\b(reports?|sales|revenue|expenses?|gst|tax)\b/, 4.5],
    [/\b(reports?|sales|revenue|expenses?|gst|tax)\b.{0,20}\b(show|view|open|get|download)\b/, 4.5],
    [/\breports?\b/, 3.5],
    [/\b(sales|revenue)\b.{0,20}\b(today|yesterday|week|month|quarter)\b/, 2.5],
    [/\b(today|yesterday|week|month)\b.{0,15}\b(sales|revenue)\b/, 2.5],
  ],
  summarize_day: [
    [/\b(summar\w*|summary|briefing|recap|overview)\b.{0,30}\b(day|today|business)\b/, 5],
    [/\b(today|day|daily)\b.{0,15}\b(summary|briefing|recap)\b/, 5],
    [/\bsummar\w*\b/, 1.5],
    [/\bhow\b.{0,20}\b(business|day)\b/, 3],
  ],
  find_customer: [
    [/\b(find|search|lookup|look up|locate|who is|get|show)\b.{0,25}\b(customer|contact|client)s?\b/, 4.5],
    [/\b(customer|contact|client)s?\b.{0,20}\b(find|search|lookup|locate)\b/, 4.5],
    [/\b(customer|contact)\b.{0,15}\b(details|info|number|phone)\b/, 4],
  ],
  find_invoice: [
    [/\b(find|search|lookup|locate|get|show|open)\b.{0,25}\binvoices?\b/, 4],
    [/\binvoices?\b.{0,20}\b(find|search|lookup|locate|show)\b/, 4],
    [/\binvoice\b.{0,15}\b(number|no|status)\b/, 4],
  ],
  identify_overdue_payments: [
    [/\b(which|who|list|show|identify|find)\b.{0,40}\b(pending|overdue|unpaid|outstanding|due)\b/, 4.5],
    [/\b(pending|overdue|unpaid|outstanding)\b.{0,30}\b(payments?|invoices?|customers?|dues?)\b/, 3],
    [/\b(payments?|invoices?|customers?)\b.{0,20}\b(pending|overdue|unpaid|outstanding)\b/, 3],
    [/\b(pending|overdue|unpaid|outstanding)\b/, 1.5],
  ],
  analyze_revenue: [
    [/\b(analy[sz]e|analysis|trend|trends|compare|comparison|growth|insights?|performance)\b.{0,30}\b(revenue|sales|business|income)\b/, 5.5],
    [/\b(revenue|sales)\b.{0,20}\b(trend|growth|analysis|analy[sz]e|compare|comparison)\b/, 5.5],
    [/\bhow\b.{0,15}\b(revenue|sales)\b.{0,20}\b(doing|trending|performing|growth)\b/, 5],
  ],
  forecast_cash_flow: [
    [/\b(forecast|predict|projection|estimate|expected)\b/, 4],
    [/\bcashflow\b/, 4],
  ],
  suggest_reorder: [
    [/\b(reorder|restock|replenish)\b/, 4.5],
    [/\b(what|which)\b.{0,20}\b(order|buy)\b/, 4],
  ],
  summarize_customer: [
    [/\b(summar\w*|summary|brief|overview)\b.{0,30}\bcustomer\b/, 5.5],
    [/\bcustomer\b.{0,20}\b(summary|summarize|summarise|status)\b/, 4.5],
  ],
  summarize_lead: [
    [/\b(summar\w*|summary|brief|overview)\b.{0,30}\blead\b/, 5.5],
    [/\blead\b.{0,20}\b(summary|summarize|summarise|status)\b/, 4.5],
  ],
  generate_message: [
    [/\b(write|draft|compose|generate|create|prepare)\b.{0,25}\b(message|email|whatsapp|text|reply)\b/, 6],
    [/\b(message|email|whatsapp|text)\b.{0,15}\b(write|draft|compose|generate|create)\b/, 6],
    [/\bmessage\b/, 2],
  ],
  create_task: [
    [/\b(create|add|new|make)\b.{0,15}\b(task|todo)\b/, 5],
    [/\b(task|todo)\b.{0,25}\b(create|add|make)\b/, 5],
    [/\b(task|todo)\b/, 2.5],
    [/\bremind me to\b/, 5],
  ],
};

export type Classification = { intent: IntentName | "unknown"; confidence: number; score: number; alternatives: { intent: IntentName; score: number }[] };

export const MIN_SCORE = 2.5;

export function classify(tokens: string[], weights?: Partial<Record<IntentName, number>>): Classification {
  const text = tokens.join(" ");
  const scored = INTENTS.map((intent) => {
    let s = 0;
    for (const [re, w] of RULES[intent]) if (re.test(text)) s += w;
    return { intent, score: Math.max(0, s * (weights?.[intent] ?? 1)) };
  }).sort((a, b) => b.score - a.score);
  const top = scored[0];
  const second = scored[1]?.score ?? 0;
  if (top.score < MIN_SCORE) return { intent: "unknown", confidence: 0.05, score: top.score, alternatives: scored.slice(0, 3).filter((s) => s.score > 0) };
  const strength = 1 - Math.exp(-top.score / 3);
  const margin = (top.score - second) / top.score;
  // Affine calibration fitted so that confidence tracks observed accuracy on the evaluation set (see docs/JAI_EVALUATION.md).
  const raw = strength * (0.5 + 0.5 * margin);
  const confidence = Math.min(0.98, Math.round((0.3 + 0.7 * raw) * 100) / 100);
  return { intent: top.intent, confidence, score: top.score, alternatives: scored.slice(1, 4).filter((s) => s.score > 0) };
}
