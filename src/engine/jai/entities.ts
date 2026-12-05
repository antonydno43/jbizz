/**
 * JAI entity extraction: amounts (12000, 12,000, 12k, "25 thousand", Hindi number words), quantities,
 * relative dates (timezone-aware via the supplied "today"), people, products, stages, report types.
 * Amounts are computed with BigInt fixed-point arithmetic — never floating point.
 */
import { addDays, dayOfWeek, endOfMonth, addMonthsFirst, startOfMonth, startOfWeek, type DateRange } from "@/lib/dates";
import { FILLERS, LEXICON, hasDevanagari, transliterate } from "./language";

const SCALE = 10000n;

const NUM_WORDS: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
  thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, twentyfive: 25,
  thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
};
const MULT: Record<string, bigint> = { hundred: 100n, thousand: 1000n, k: 1000n, lakh: 100000n, lakhs: 100000n, crore: 10000000n, cr: 10000000n, million: 1000000n };
const UNIT_WORDS = new Set(["units", "unit", "pcs", "pc", "piece", "pieces", "qty", "quantity", "nos", "kg", "box", "boxes", "packs"]);
const CURRENCY = new Set(["rs", "rupees", "rupee", "inr"]);
const ORDINAL = new Set(["st", "nd", "rd", "th"]);

const isDigits = (t: string) => /^\d+(?:\.\d+)?$/.test(t);
function toScaled(t: string): bigint {
  const [i, f = ""] = t.split(".");
  return BigInt(i) * SCALE + BigInt((f + "0000").slice(0, 4));
}

type Span = { start: number; end: number; scaled: bigint; hasMult: boolean; digits: boolean };

export function numberSpans(tokens: string[]): Span[] {
  const spans: Span[] = [];
  let i = 0;
  while (i < tokens.length) {
    if (!isDigits(tokens[i]) && !(tokens[i] in NUM_WORDS)) {
      i++;
      continue;
    }
    let total = 0n;
    let chunk = 0n;
    let hasMult = false;
    let digits = false;
    let j = i;
    while (j < tokens.length) {
      const t = tokens[j];
      if (isDigits(t)) {
        if (chunk !== 0n) break;
        chunk = toScaled(t);
        digits = true;
        j++;
      } else if (t in NUM_WORDS) {
        chunk += BigInt(NUM_WORDS[t]) * SCALE;
        j++;
      } else if (t in MULT) {
        if (chunk === 0n) break;
        total += chunk * MULT[t];
        chunk = 0n;
        hasMult = true;
        j++;
      } else break;
    }
    total += chunk;
    spans.push({ start: i, end: j - 1, scaled: total, hasMult, digits });
    i = Math.max(j, i + 1);
  }
  return spans;
}

const toMinor = (scaled: bigint) => Number((scaled * 100n + SCALE / 2n) / SCALE);
const toInt = (scaled: bigint) => Number(scaled / SCALE);

export function extractAmountMinor(tokens: string[]): number | undefined {
  for (const s of numberSpans(tokens)) {
    const next = tokens[s.end + 1];
    const prev = tokens[s.start - 1];
    if (next && (UNIT_WORDS.has(next) || ORDINAL.has(next))) continue;
    const currencyAdj = (prev && CURRENCY.has(prev)) || (next && CURRENCY.has(next));
    if (!s.digits && !s.hasMult && !currencyAdj) continue;
    if (s.scaled <= 0n) continue;
    return toMinor(s.scaled);
  }
  return undefined;
}

export function extractQuantity(tokens: string[], preferPlain: boolean): number | undefined {
  const spans = numberSpans(tokens);
  for (const s of spans) {
    const next = tokens[s.end + 1];
    if (next && UNIT_WORDS.has(next)) return toInt(s.scaled);
  }
  if (preferPlain) for (const s of spans) if (s.digits && !s.hasMult && !ORDINAL.has(tokens[s.end + 1] ?? "")) return toInt(s.scaled);
  return undefined;
}

/* ───── dates ───── */
const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

export type DateEntities = { date?: string; range?: DateRange };

export function extractDates(tokens: string[], today: string, pastHint = false): DateEntities {
  const t = tokens.join(" ");
  if (/\bthis month\b/.test(t)) return { range: { from: startOfMonth(today), to: today, label: "This month" } };
  if (/\blast month\b/.test(t)) {
    const s = addMonthsFirst(today, -1);
    return { range: { from: s, to: endOfMonth(s), label: "Last month" } };
  }
  if (/\bthis week\b/.test(t)) return { range: { from: startOfWeek(today), to: today, label: "This week" } };
  if (/\blast week\b/.test(t)) {
    const s = addDays(startOfWeek(today), -7);
    return { range: { from: s, to: addDays(s, 6), label: "Last week" } };
  }
  const wd = tokens.findIndex((x) => WEEKDAYS.includes(x));
  if (wd >= 0) {
    const target = WEEKDAYS.indexOf(tokens[wd]);
    let diff = (target - dayOfWeek(today) + 7) % 7;
    if (diff === 0) diff = 7;
    return { date: addDays(today, diff) };
  }
  if (/\bdayaftertomorrow\b/.test(t)) return { date: addDays(today, 2) };
  if (/\bnext week\b/.test(t)) return { date: addDays(today, 7) };
  if (/\bnext month\b/.test(t)) return { date: addMonthsFirst(today, 1) };
  if (/\byesterday\b/.test(t)) return { date: addDays(today, -1), range: { from: addDays(today, -1), to: addDays(today, -1), label: "Yesterday" } };
  if (/\btomorrow\b/.test(t)) return pastHint ? { date: addDays(today, -1), range: { from: addDays(today, -1), to: addDays(today, -1), label: "Yesterday" } } : { date: addDays(today, 1) };
  if (/\btoday\b/.test(t)) return { date: today, range: { from: today, to: today, label: "Today" } };
  for (let i = 0; i < tokens.length - 1; i++) {
    if (isDigits(tokens[i]) && ORDINAL.has(tokens[i + 1])) {
      const day = Number(tokens[i]);
      if (day < 1 || day > 31) continue;
      const [y, m, d] = today.split("-").map(Number);
      let monthStart = `${y}-${String(m).padStart(2, "0")}-01`;
      if (day < d) monthStart = addMonthsFirst(monthStart, 1);
      const last = Number(endOfMonth(monthStart).slice(8, 10));
      return { date: `${monthStart.slice(0, 8)}${String(Math.min(day, last)).padStart(2, "0")}` };
    }
  }
  return {};
}

export const hasPastMarker = (raw: string) => /(\btha\b|\bthi\b|\bhua\b|\bhui\b|\bkiya\b|\bgaya\b|था|थी|हुआ|हुई|किया|गया)/i.test(raw);

/* ───── people / products / misc ───── */
const STOP = new Set([
  "the", "a", "an", "all", "customer", "customers", "client", "clients", "contact", "contacts", "my", "me", "him", "her", "them", "it", "this", "that",
  "today", "tomorrow", "yesterday", "whom", "whose", "who", "which", "what", "every", "each", "any", "invoice", "invoices", "product", "products", "item", "items",
  "lead", "leads", "stock", "report", "expense", "expenses", "for", "to", "from", "of", "on", "at", "in", "by", "with", "and", "or", "is", "are", "has", "have", "had", "as",
  "after", "before", "till", "next", "last", "overdue", "pending", "unpaid", "stage", "new", "low", "phone", "email", "number", "payment", "payments", "amount",
  "thousand", "lakh", "k", "rs", "rupees", "inr", "units", "unit", "pcs", "worth", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday",
  "month", "week", "day", "days", "up", "followup", "follow", "send", "task", "tasks", "quote", "quotation", "reminder", "reminders", "message", "email", "whatsapp",
  "lost", "won", "proposal", "contacted", "qualification", "interested", "negotiation", "converted", "qualified", "no", "not", "yet", "please", "sales", "revenue", "gst", "tax",
  "call", "find", "search", "locate", "summarize", "summarise", "draft", "save", "register", "move", "write", "compose", "generate", "fuel", "rent", "tea", "travel", "salary", "internet", "electricity", "kharcha", "sir", "madam", "mr", "mrs", "ms", "dr", "i", "we", "you", "need", "should", "how", "much", "many",
]);
const COMMAND_WORDS = new Set(Object.values(LEXICON));
const isStop = (w: string) => {
  const l = w.normalize("NFC").toLowerCase();
  return STOP.has(l) || FILLERS.has(l) || LEXICON[l] !== undefined || COMMAND_WORDS.has(l) || /^\d/.test(l) || l.length < 2;
};

const WORD = "[\\p{L}\\p{M}.']+";
const KW = "(?:for|to|from|of|named|called|customer|client|contact|lead|with|save|register|move|find|search|locate|summarize|summarise|call|email|text|draft|ग्राहक|संपर्क|लीड|बिल)";
// Lookahead capture: keyword matches never consume the words that follow, so nested keywords still match.
const RE_KEYWORD = new RegExp(`(?<![\\p{L}\\p{M}])${KW}(?=\\s+(${WORD}(?:\\s+${WORD}){0,3}))`, "giu");
const RE_PAID = /(\p{Lu}[\p{L}.']*(?:\s+\p{Lu}[\p{L}.']*){0,2})\s+(?:has\s+|have\s+)?paid(?![\p{L}])/u;
const RE_PARTICLE = /((?:[\p{L}\p{M}]+\s+){0,2}[\p{L}\p{M}]+)\s+(?:ko|ka|ke|ki|se|को|का|के|की|से|ग्राहक|लीड|संपर्क|customer|lead|contact)(?![\p{L}\p{M}])/giu;

function takeName(words: string[]): string | null {
  const w = [...words];
  while (w.length && isStop(w[0])) w.shift();
  const out: string[] = [];
  for (const x of w) {
    if (isStop(x)) break;
    out.push(x.replace(/^\.+|\.+$/g, ""));
    if (out.length === 3) break;
  }
  return out.length ? out.join(" ") : null;
}

export function extractPerson(raw: string): string | null {
  const text = raw.normalize("NFC");
  const paid = RE_PAID.exec(text);
  if (paid && !isStop(paid[1].split(/\s+/)[0])) return paid[1];
  // Several keywords may match ("need to follow up with Amit Sharma"): prefer the longest name, then the latest.
  let best: string | null = null;
  for (const m of text.matchAll(RE_KEYWORD)) {
    const name = takeName(m[1].trim().split(/\s+/));
    if (name && (!best || name.split(" ").length >= best.split(" ").length)) best = name;
  }
  if (best) return finalizeName(best);
  for (const m of text.matchAll(RE_PARTICLE)) {
    const words = m[1].trim().split(/\s+/);
    while (words.length && isStop(words[words.length - 1])) words.pop();
    if (!words.length) continue;
    const last = words[words.length - 1];
    const prev = words[words.length - 2];
    const name = prev && !isStop(prev) && (hasDevanagari(prev) || /^\p{Lu}/u.test(prev)) ? `${prev} ${last}` : last;
    return finalizeName(name);
  }
  return null;
}
const finalizeName = (n: string) => (hasDevanagari(n) ? transliterate(n) : n);

const TOKEN = "([\\p{L}\\p{N}][\\p{L}\\p{N}_-]*)";
export function extractProduct(raw: string): string | null {
  const pats = [
    new RegExp(`(?<![\\p{L}\\p{M}])(?:product|item|sku)\\s+(?:named\\s+)?${TOKEN}`, "iu"),
    new RegExp(`(?:units?|pcs|pieces|qty)\\s+of\\s+${TOKEN}`, "iu"),
    new RegExp(`stock\\s+(?:of|for)\\s+${TOKEN}`, "iu"),
    new RegExp(`${TOKEN}\\s+(?:product|item)(?![\\p{L}])`, "iu"),
  ];
  for (const p of pats) {
    const m = p.exec(raw);
    if (m && !isStop(m[1]) && !/^\d+$/.test(m[1])) return m[1];
  }
  return null;
}

const STAGES: Record<string, string> = { qualification: "qualification", qualified: "qualification", contacted: "contacted", interested: "interested", proposal: "proposal", negotiation: "negotiation", converted: "converted", won: "converted", lost: "lost" };
export function extractStage(tokens: string[]): string | null {
  for (const t of tokens) if (STAGES[t]) return STAGES[t];
  return null;
}

export type ReportType = "sales" | "expenses" | "tax" | "inventory" | "receivables" | "crm";
export function extractReportType(tokens: string[]): ReportType {
  const t = new Set(tokens);
  if (t.has("expense")) return "expenses";
  if (t.has("gst") || t.has("tax")) return "tax";
  if (t.has("stock") || t.has("inventory")) return "inventory";
  if (t.has("pending") || t.has("overdue") || t.has("receivables") || t.has("unpaid")) return "receivables";
  if (t.has("lead")) return "crm";
  return "sales";
}

export const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;
export const PHONE_RE = /(?:\+?91[\s-]?)?[6-9]\d{9}/;

/** Removes the first occurrence of `seq` inside `tokens` (used to keep SKUs from being read as amounts). */
export function removeSequence(tokens: string[], seq: string[]): string[] {
  if (!seq.length) return tokens;
  for (let i = 0; i <= tokens.length - seq.length; i++) {
    if (seq.every((s, k) => tokens[i + k] === s)) return [...tokens.slice(0, i), ...tokens.slice(i + seq.length)];
  }
  return tokens;
}
