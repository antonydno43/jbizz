import { describe, expect, it } from "vitest";
import { parseCommand } from "@/engine/jai/parser";
import { buildDataset } from "@/engine/jai/dataset";
import { evaluateEngine, QUALITY_GATE } from "@/engine/jai/evaluate";
import { transliterate } from "@/engine/jai/language";
import { jaroWinkler, rankMatches, trigramSimilarity } from "@/engine/jai/fuzzy";
import { forecastDaily, iqrAnomalies, paymentDelayRisk, scoreLead, suggestReorder, zScoreAnomalies } from "@/engine/jai/insights";
import { composeMessage } from "@/engine/jai/compose";

const TODAY = "2026-05-13"; // a Wednesday
const parse = (t: string) => parseCommand(t, { today: TODAY });

describe("JAI parsing (spec examples)", () => {
  it("create invoice for Rajesh for 12,000", () => {
    const p = parse("Create an invoice for Rajesh for 12,000.");
    expect(p.intent).toBe("create_invoice");
    expect(p.entities.amountMinor).toBe(1200000);
    expect(p.entities.personQuery).toBe("Rajesh");
    expect(p.requiresConfirmation).toBe(true);
    expect(p.confidence).toBeGreaterThan(0.6);
  });
  it("add 50 units of product ABC", () => {
    const p = parse("Add 50 units of product ABC.");
    expect(p.intent).toBe("add_stock");
    expect(p.entities.quantity).toBe(50);
    expect(p.entities.productQuery).toBe("ABC");
    expect(p.entities.amountMinor).toBeUndefined();
  });
  it("show me today's sales", () => {
    const p = parse("Show me today's sales.");
    expect(p.intent).toBe("show_report");
    expect(p.entities.range).toMatchObject({ from: TODAY, to: TODAY });
    expect(p.requiresConfirmation).toBe(false);
  });
  it("pending payments / remind overdue", () => {
    expect(parse("Which customers have pending payments?").intent).toBe("identify_overdue_payments");
    expect(parse("Remind customers whose invoices are overdue.").intent).toBe("send_reminder");
  });
  it("Hinglish follow-up with relative date", () => {
    const p = parse("Kal mujhe Rajesh ko follow-up bhejna hai.");
    expect(p.intent).toBe("schedule_followup");
    expect(p.language).toBe("hinglish");
    expect(p.entities.date).toBe("2026-05-14");
    expect(p.entities.personQuery).toBe("Rajesh");
  });
  it("25 thousand and send it", () => {
    const p = parse("Create an invoice for 25 thousand and send it to the customer.");
    expect(p.intent).toBe("create_invoice");
    expect(p.entities.amountMinor).toBe(2500000);
    expect(p.entities.sendRequested).toBe(true);
  });
});

describe("JAI entity extraction", () => {
  it.each([
    ["invoice for Amit for 12000", 1200000],
    ["invoice for Amit for 12k", 1200000],
    ["invoice for Amit for ₹7,500", 750000],
    ["invoice for Amit for 1.5 lakh", 15000000],
    ["Amit ke liye paanch hazaar ka bill banao", 500000],
    ["invoice for Amit for twenty five thousand", 2500000],
    ["invoice for Amit for 12,345.50", 1234550],
  ])("amount %s", (text, minor) => {
    expect(parse(text).entities.amountMinor).toBe(minor);
  });

  it("relative dates", () => {
    expect(parse("follow up with Amit next Monday").entities.date).toBe("2026-05-18");
    expect(parse("follow up with Amit on 15th").entities.date).toBe("2026-05-15");
    expect(parse("follow up with Amit on 10th").entities.date).toBe("2026-06-10");
    expect(parse("follow up with Amit agle hafte").entities.date).toBe("2026-05-20");
    expect(parse("show sales yesterday").entities.range).toMatchObject({ from: "2026-05-12" });
  });

  it("does not treat quantities or SKUs as money", () => {
    expect(parse("Add 50 units of product XL200").entities.amountMinor).toBeUndefined();
  });

  it("extracts email and phone", () => {
    const p = parse("Add contact Neha phone 9876543210 email neha@example.com");
    expect(p.entities.phone).toBe("9876543210");
    expect(p.entities.email).toBe("neha@example.com");
    expect(p.entities.personQuery).toBe("Neha");
  });

  it("rejects unknown chatter", () => {
    expect(parse("tell me a joke").intent).toBe("unknown");
    expect(parse("tell me a joke").needsClarification).toBe(true);
  });
});

describe("transliteration & fuzzy matching", () => {
  it("transliterates Devanagari names", () => {
    expect(transliterate("राजेश")).toBe("rajesh");
    expect(transliterate("सुनील")).toBe("sunil");
    expect(transliterate("अमित शर्मा")).toBe("amit sharma");
  });
  it("matches near names", () => {
    expect(jaroWinkler("rajesh", "rajesh")).toBe(1);
    expect(jaroWinkler("rajesh", "rajes")).toBeGreaterThan(0.9);
    expect(trigramSimilarity("sharma", "sharman")).toBeGreaterThan(0.5);
    const ranked = rankMatches("rajsh", ["Amit Verma", "Rajesh Kumar", "Priya"], (x) => x);
    expect(ranked[0].item).toBe("Rajesh Kumar");
  });
});

describe("JAI insights", () => {
  it("forecasts with weekday seasonality and labels it as an estimate", () => {
    const history = Array.from({ length: 28 }, (_, i) => {
      const d = new Date(Date.UTC(2026, 3, 1 + i));
      return { date: d.toISOString().slice(0, 10), value: d.getUTCDay() === 6 ? 0 : 10000 };
    });
    const f = forecastDaily(history, 7);
    expect(f.points).toHaveLength(7);
    expect(f.points.some((p) => p.value === 0)).toBe(true);
    expect(f.disclaimer).toMatch(/estimate/);
  });
  it("detects anomalies", () => {
    const v = [100, 102, 98, 101, 99, 100, 103, 97, 5000];
    expect(zScoreAnomalies(v, 2.5)).toEqual([8]);
    expect(iqrAnomalies(v)).toEqual([8]);
  });
  it("scores leads and suggests reorders", () => {
    const hot = scoreLead({ stage: "negotiation", valueMinor: 20000000, hasEmail: true, hasPhone: true, source: "referral", daysSinceActivity: 1 });
    const cold = scoreLead({ stage: "new", valueMinor: 0, hasEmail: false, hasPhone: false, source: "manual", daysSinceActivity: 30 });
    expect(hot.score).toBeGreaterThan(cold.score);
    const r = suggestReorder({ stockQty: 5, reorderLevel: 10, avgDailyDemand: 2, demandStdDev: 1, leadTimeDays: 7 });
    expect(r.shouldReorder).toBe(true);
    expect(r.suggestedQty).toBeGreaterThan(0);
    expect(paymentDelayRisk({ daysOverdue: 60, outstandingMinor: 5000000, historicalLateRate: 0.8 })).toBeGreaterThan(paymentDelayRisk({ daysOverdue: 0, outstandingMinor: 10000, historicalLateRate: 0 }));
  });
  it("composes tone-aware messages in English and Hindi", () => {
    const base = { kind: "payment_reminder" as const, customerName: "Rajesh", businessName: "Acme", invoiceNumber: "INV/2025-26/0001", amountText: "₹12,000.00" };
    expect(composeMessage({ ...base, tone: "firm", language: "en" })).toContain("today");
    expect(composeMessage({ ...base, tone: "polite", language: "hi" })).toContain("Rajesh");
  });
});

describe("JAI quality gate", () => {
  const data = buildDataset();
  for (const lang of ["en", "hinglish", "hi"] as const) {
    it(`has at least ${QUALITY_GATE.minPerLanguage} labeled examples for ${lang}`, () => {
      expect(data[lang].length).toBeGreaterThanOrEqual(QUALITY_GATE.minPerLanguage);
    });
  }
  const all = [...data.en, ...data.hinglish, ...data.hi];
  const report = evaluateEngine(all, parse);
  it("meets accuracy, F1, entity, false-positive and calibration thresholds", () => {
    const failures = all.filter((e) => parse(e.text).intent !== e.intent).slice(0, 25).map((e) => `${e.language}: "${e.text}" -> ${parse(e.text).intent} (expected ${e.intent})`);
    console.log(`JAI eval: n=${report.total} acc=${report.accuracy.toFixed(3)} macroF1=${report.macroF1.toFixed(3)} entity=${report.entityAccuracy.toFixed(3)} (${report.entityChecked}) fpr=${report.falsePositiveRate.toFixed(3)} ece=${report.calibrationError.toFixed(3)}`);
    if (failures.length) console.log(failures.join("\n"));
    expect(report.accuracy).toBeGreaterThanOrEqual(QUALITY_GATE.accuracy);
    expect(report.macroF1).toBeGreaterThanOrEqual(QUALITY_GATE.macroF1);
    expect(report.entityAccuracy).toBeGreaterThanOrEqual(QUALITY_GATE.entityAccuracy);
    expect(report.falsePositiveRate).toBeLessThanOrEqual(QUALITY_GATE.falsePositiveRate);
    expect(report.calibrationError).toBeLessThanOrEqual(QUALITY_GATE.calibrationError);
  });
  for (const lang of ["en", "hinglish", "hi"] as const) {
    it(`per-language accuracy for ${lang}`, () => {
      const r = evaluateEngine(data[lang], parse);
      console.log(`  ${lang}: n=${r.total} acc=${r.accuracy.toFixed(3)} entity=${r.entityAccuracy.toFixed(3)}`);
      expect(r.accuracy).toBeGreaterThanOrEqual(0.88);
    });
  }
});
