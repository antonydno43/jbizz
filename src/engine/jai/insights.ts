/**
 * JAI deterministic insights. Pure functions, no I/O. All forecasts are ESTIMATES, never facts.
 */
import { addDays, dayOfWeek } from "@/lib/dates";

export type SeriesPoint = { date: string; value: number };

export function ewma(values: number[], alpha = 0.3): number {
  if (values.length === 0) return 0;
  let level = values[0];
  for (let i = 1; i < values.length; i++) level = alpha * values[i] + (1 - alpha) * level;
  return level;
}

/** Fills missing days with zero so weekday seasonality is not biased by sparse data. */
export function fillDaily(series: SeriesPoint[], from: string, to: string): SeriesPoint[] {
  const map = new Map(series.map((p) => [p.date, p.value]));
  const out: SeriesPoint[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push({ date: d, value: map.get(d) ?? 0 });
  return out;
}

export type Forecast = {
  points: SeriesPoint[];
  total: number;
  method: string;
  confidence: "low" | "medium";
  disclaimer: string;
};

/** EWMA level of de-seasonalised history × weekday factors. Needs ≥14 days for seasonality, else flat. */
export function forecastDaily(history: SeriesPoint[], horizonDays: number): Forecast {
  const disclaimer = "This is a statistical estimate based on past data, not a guaranteed outcome.";
  if (history.length === 0) return { points: [], total: 0, method: "none", confidence: "low", disclaimer };
  const overall = history.reduce((a, p) => a + p.value, 0) / history.length;
  const factors = new Array<number>(7).fill(1);
  const useSeasonality = history.length >= 14 && overall > 0;
  if (useSeasonality) {
    const sums = new Array<number>(7).fill(0);
    const counts = new Array<number>(7).fill(0);
    for (const p of history) {
      const d = dayOfWeek(p.date);
      sums[d] += p.value;
      counts[d] += 1;
    }
    for (let d = 0; d < 7; d++) factors[d] = counts[d] > 0 ? sums[d] / counts[d] / overall : 1;
  }
  const deseason = history.map((p) => (factors[dayOfWeek(p.date)] > 0 ? p.value / factors[dayOfWeek(p.date)] : p.value));
  const level = ewma(deseason, 0.25);
  const last = history[history.length - 1].date;
  const points: SeriesPoint[] = [];
  for (let i = 1; i <= horizonDays; i++) {
    const date = addDays(last, i);
    points.push({ date, value: Math.max(0, Math.round(level * factors[dayOfWeek(date)])) });
  }
  return {
    points,
    total: points.reduce((a, p) => a + p.value, 0),
    method: useSeasonality ? "EWMA level with weekday seasonality" : "EWMA level (flat; <14 days of data)",
    confidence: history.length >= 45 ? "medium" : "low",
    disclaimer,
  };
}

export function zScoreAnomalies(values: number[], threshold = 3): number[] {
  if (values.length < 5) return [];
  const mean = values.reduce((a, v) => a + v, 0) / values.length;
  const sd = Math.sqrt(values.reduce((a, v) => a + (v - mean) ** 2, 0) / values.length);
  if (sd === 0) return [];
  return values.flatMap((v, i) => (Math.abs((v - mean) / sd) >= threshold ? [i] : []));
}

export function iqrAnomalies(values: number[], k = 1.5): number[] {
  if (values.length < 5) return [];
  const sorted = [...values].sort((a, b) => a - b);
  const q = (p: number) => {
    const pos = (sorted.length - 1) * p;
    const lo = Math.floor(pos);
    const hi = Math.ceil(pos);
    return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
  };
  const q1 = q(0.25);
  const q3 = q(0.75);
  const iqr = q3 - q1;
  return values.flatMap((v, i) => (v < q1 - k * iqr || v > q3 + k * iqr ? [i] : []));
}

const STAGE_POINTS: Record<string, number> = { new: 5, qualification: 15, contacted: 25, interested: 40, proposal: 55, negotiation: 70, converted: 100, lost: 0 };
const SOURCE_POINTS: Record<string, number> = { referral: 10, website: 6, whatsapp: 6, manual: 3, jai: 3 };

export type LeadScoreInput = {
  stage: string;
  valueMinor: number;
  hasEmail: boolean;
  hasPhone: boolean;
  source: string;
  daysSinceActivity: number;
};

/** 0–100 score from stage, deal size, contactability, source quality and recency. Explainable by design. */
export function scoreLead(i: LeadScoreInput): { score: number; reasons: string[] } {
  if (i.stage === "lost") return { score: 0, reasons: ["Lead is marked lost"] };
  if (i.stage === "converted") return { score: 100, reasons: ["Lead converted"] };
  const reasons: string[] = [];
  let s = (STAGE_POINTS[i.stage] ?? 5) * 0.55;
  reasons.push(`Stage "${i.stage}"`);
  const valueRupees = i.valueMinor / 100;
  const valuePts = valueRupees >= 100000 ? 15 : valueRupees >= 25000 ? 10 : valueRupees > 0 ? 5 : 0;
  s += valuePts;
  if (valuePts) reasons.push("Deal value recorded");
  if (i.hasEmail) s += 5;
  if (i.hasPhone) s += 7;
  if (i.hasEmail || i.hasPhone) reasons.push("Reachable contact details");
  s += SOURCE_POINTS[i.source] ?? 3;
  const recency = i.daysSinceActivity <= 3 ? 12 : i.daysSinceActivity <= 7 ? 8 : i.daysSinceActivity <= 14 ? 3 : -8;
  s += recency;
  reasons.push(i.daysSinceActivity > 14 ? `Inactive for ${i.daysSinceActivity} days` : `Active ${i.daysSinceActivity} day(s) ago`);
  return { score: Math.max(0, Math.min(99, Math.round(s))), reasons };
}

export function suggestNextAction(stage: string, daysSinceActivity: number): string {
  if (daysSinceActivity > 14 && stage !== "converted" && stage !== "lost") return "Lead is inactive — send a polite check-in or mark it lost.";
  switch (stage) {
    case "new":
      return "Qualify the lead: confirm need, budget and timeline.";
    case "qualification":
      return "Make first contact and schedule a follow-up.";
    case "contacted":
      return "Share product details and ask about their requirements.";
    case "interested":
      return "Prepare a quote and send it with a clear validity date.";
    case "proposal":
      return "Follow up on the proposal within 2 days.";
    case "negotiation":
      return "Resolve open objections and agree payment terms.";
    case "converted":
      return "Create the first invoice for this customer.";
    default:
      return "No action needed.";
  }
}

export type ReorderInput = { stockQty: number; reorderLevel: number; avgDailyDemand: number; demandStdDev: number; leadTimeDays: number; coverageDays?: number };
export type ReorderSuggestion = { safetyStock: number; reorderPoint: number; suggestedQty: number; shouldReorder: boolean; daysOfStockLeft: number | null };

/** Safety stock = z * σ_daily * √lead time (z=1.65 ≈ 95% service level). */
export function suggestReorder(i: ReorderInput): ReorderSuggestion {
  const safetyStock = Math.ceil(1.65 * i.demandStdDev * Math.sqrt(Math.max(1, i.leadTimeDays)));
  const reorderPoint = Math.max(i.reorderLevel, Math.ceil(i.avgDailyDemand * i.leadTimeDays) + safetyStock);
  const target = Math.ceil(i.avgDailyDemand * (i.coverageDays ?? 30)) + safetyStock;
  const shouldReorder = i.stockQty <= reorderPoint && (i.avgDailyDemand > 0 || i.reorderLevel > 0);
  return {
    safetyStock,
    reorderPoint,
    suggestedQty: shouldReorder ? Math.max(0, target - i.stockQty) : 0,
    shouldReorder,
    daysOfStockLeft: i.avgDailyDemand > 0 ? Math.floor(i.stockQty / i.avgDailyDemand) : null,
  };
}

/** Logistic payment-delay risk (0–1) from days overdue, amount and the customer's historical late rate. */
export function paymentDelayRisk(i: { daysOverdue: number; outstandingMinor: number; historicalLateRate: number }): number {
  const x = -2 + 0.06 * Math.max(0, i.daysOverdue) + 2.2 * i.historicalLateRate + 0.35 * Math.log10(Math.max(1, i.outstandingMinor / 100) / 1000 + 1);
  return Math.round((1 / (1 + Math.exp(-x))) * 100) / 100;
}
