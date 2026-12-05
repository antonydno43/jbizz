import type { DateRange } from "@/lib/dates";
import { classify, INTENT_META, type Classification, type IntentName, type Risk } from "./classifier";
import {
  EMAIL_RE,
  PHONE_RE,
  extractAmountMinor,
  extractDates,
  extractPerson,
  extractProduct,
  extractQuantity,
  extractReportType,
  extractStage,
  hasPastMarker,
  removeSequence,
  type ReportType,
} from "./entities";
import { canonicalize, detectLanguage, type Language } from "./language";

export const MODEL_VERSION = "jai-det-1.0.0";
export const CLARIFY_THRESHOLD = 0.5;

export type ParsedEntities = {
  amountMinor?: number;
  currency?: "INR";
  quantity?: number;
  date?: string;
  range?: DateRange;
  personQuery?: string;
  productQuery?: string;
  stage?: string;
  reportType?: ReportType;
  email?: string;
  phone?: string;
  sendRequested?: boolean;
};

export type ParsedCommand = {
  text: string;
  language: Language;
  intent: IntentName | "unknown";
  confidence: number;
  alternatives: Classification["alternatives"];
  entities: ParsedEntities;
  risk: Risk;
  requiresConfirmation: boolean;
  proposedAction: string | null;
  needsClarification: boolean;
  modelVersion: string;
};

export type ParseOptions = { today: string; weights?: Partial<Record<IntentName, number>> };

/** Text → structured command. Pure and deterministic. Entities are UNVERIFIED until checked against the database. */
export function parseCommand(input: string, opts: ParseOptions): ParsedCommand {
  const text = input.trim().slice(0, 500);
  const language = detectLanguage(text);
  const email = EMAIL_RE.exec(text)?.[0];
  const phoneMatch = PHONE_RE.exec(text.replace(email ?? "", " "));
  const cleaned = text.replace(email ?? "", " ").replace(phoneMatch?.[0] ?? "", " ");

  const tokens = canonicalize(cleaned);
  const cls = classify(tokens, opts.weights);

  const product = extractProduct(cleaned);
  const numTokens = product ? removeSequence(tokens, canonicalize(product)) : tokens;
  const stockIntent = cls.intent === "add_stock" || cls.intent === "check_stock";

  const entities: ParsedEntities = {};
  if (email) entities.email = email.toLowerCase();
  if (phoneMatch) entities.phone = phoneMatch[0].replace(/[^\d+]/g, "");
  if (stockIntent) {
    const q = extractQuantity(numTokens, cls.intent === "add_stock");
    if (q !== undefined) entities.quantity = q;
  } else {
    const a = extractAmountMinor(numTokens);
    if (a !== undefined) {
      entities.amountMinor = a;
      entities.currency = "INR";
    }
    const q = extractQuantity(numTokens, false);
    if (q !== undefined && cls.intent === "create_invoice") entities.quantity = q;
  }
  const dates = extractDates(tokens, opts.today, hasPastMarker(cleaned));
  if (dates.date) entities.date = dates.date;
  if (dates.range) entities.range = dates.range;
  const person = extractPerson(cleaned);
  if (person) entities.personQuery = person;
  if (product) entities.productQuery = product;
  const stage = extractStage(tokens);
  if (stage) entities.stage = stage;
  if (cls.intent === "show_report" || cls.intent === "summarize_day") entities.reportType = cls.intent === "summarize_day" ? "sales" : extractReportType(tokens);
  if (cls.intent === "create_invoice" && tokens.includes("send")) entities.sendRequested = true;

  const meta = cls.intent === "unknown" ? null : INTENT_META[cls.intent];
  const risk: Risk = meta?.risk ?? "read";
  return {
    text,
    language,
    intent: cls.intent,
    confidence: cls.confidence,
    alternatives: cls.alternatives,
    entities,
    risk,
    requiresConfirmation: risk !== "read",
    proposedAction: meta && meta.executable ? cls.intent : null,
    needsClarification: cls.intent === "unknown" || cls.confidence < CLARIFY_THRESHOLD,
    modelVersion: MODEL_VERSION,
  };
}
