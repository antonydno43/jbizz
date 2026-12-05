import type { IntentName } from "./classifier";
import type { Language } from "./language";
import type { ParsedCommand } from "./parser";

export type LabeledExample = {
  text: string;
  intent: IntentName | "unknown";
  language: Language;
  entities?: { amountMinor?: number; quantity?: number; personQuery?: string };
};

export type IntentMetrics = { precision: number; recall: number; f1: number; support: number };
export type EvalReport = {
  total: number;
  accuracy: number;
  macroF1: number;
  perIntent: Record<string, IntentMetrics>;
  entityAccuracy: number;
  entityChecked: number;
  falsePositiveRate: number;
  calibrationError: number;
};

export const QUALITY_GATE = { accuracy: 0.9, macroF1: 0.88, entityAccuracy: 0.9, falsePositiveRate: 0.05, calibrationError: 0.25, minPerLanguage: 300 };

/** Computes accuracy, per-intent precision/recall/F1, entity accuracy, false-positive rate and ECE. */
export function evaluateEngine(examples: LabeledExample[], parse: (text: string) => ParsedCommand): EvalReport {
  const labels = new Set<string>();
  const tp: Record<string, number> = {};
  const fp: Record<string, number> = {};
  const fn: Record<string, number> = {};
  let correct = 0;
  let entityOk = 0;
  let entityChecked = 0;
  let negatives = 0;
  let falsePositives = 0;
  const bins = Array.from({ length: 10 }, () => ({ n: 0, conf: 0, ok: 0 }));

  for (const ex of examples) {
    const p = parse(ex.text);
    labels.add(ex.intent);
    labels.add(p.intent);
    const ok = p.intent === ex.intent;
    if (ok) {
      correct++;
      tp[ex.intent] = (tp[ex.intent] ?? 0) + 1;
    } else {
      fn[ex.intent] = (fn[ex.intent] ?? 0) + 1;
      fp[p.intent] = (fp[p.intent] ?? 0) + 1;
    }
    if (ex.intent === "unknown") {
      negatives++;
      if (p.intent !== "unknown" && !p.needsClarification) falsePositives++;
    }
    const b = bins[Math.min(9, Math.floor(p.confidence * 10))];
    b.n++;
    b.conf += p.confidence;
    b.ok += ok ? 1 : 0;
    if (ex.entities && ok) {
      entityChecked++;
      const e = p.entities;
      const good =
        (ex.entities.amountMinor === undefined || e.amountMinor === ex.entities.amountMinor) &&
        (ex.entities.quantity === undefined || e.quantity === ex.entities.quantity) &&
        (ex.entities.personQuery === undefined || e.personQuery?.toLowerCase() === ex.entities.personQuery.toLowerCase());
      if (good) entityOk++;
    }
  }

  const perIntent: Record<string, IntentMetrics> = {};
  let f1Sum = 0;
  let f1N = 0;
  for (const l of labels) {
    const t = tp[l] ?? 0;
    const precision = t + (fp[l] ?? 0) === 0 ? 0 : t / (t + (fp[l] ?? 0));
    const recall = t + (fn[l] ?? 0) === 0 ? 0 : t / (t + (fn[l] ?? 0));
    const f1 = precision + recall === 0 ? 0 : (2 * precision * recall) / (precision + recall);
    const support = t + (fn[l] ?? 0);
    perIntent[l] = { precision, recall, f1, support };
    if (support > 0) {
      f1Sum += f1;
      f1N++;
    }
  }
  const ece = bins.reduce((a, b) => (b.n === 0 ? a : a + (b.n / examples.length) * Math.abs(b.ok / b.n - b.conf / b.n)), 0);
  return {
    total: examples.length,
    accuracy: correct / examples.length,
    macroF1: f1N ? f1Sum / f1N : 0,
    perIntent,
    entityAccuracy: entityChecked ? entityOk / entityChecked : 1,
    entityChecked,
    falsePositiveRate: negatives ? falsePositives / negatives : 0,
    calibrationError: ece,
  };
}
