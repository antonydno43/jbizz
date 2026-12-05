import { describe, expect, it } from "vitest";
import { calculateGst, invoiceNumber } from "@/server/domain/gst";
import { gstinCheckChar, isValidGstin } from "@/lib/india";
import { formatMoney, parseMoneyToMinor } from "@/lib/money";
import { financialYear, resolveRange } from "@/lib/dates";
import { assertTransition, canTransition } from "@/server/domain/invoice-status";
import { weightedAverageCost } from "@/server/domain/inventory-math";

const line = (over: Partial<Parameters<typeof calculateGst>[0]["lines"][number]> = {}) => ({ description: "Widget", hsn: "8471", qty: 2, unitPriceMinor: 50000, gstRateBp: 1800, ...over });

describe("GST engine", () => {
  it("splits CGST/SGST for intra-state supply", () => {
    const r = calculateGst({ lines: [line()], supplierStateCode: "27", placeOfSupplyStateCode: "27" });
    expect(r.taxableMinor).toBe(100000);
    expect(r.cgstMinor).toBe(9000);
    expect(r.sgstMinor).toBe(9000);
    expect(r.igstMinor).toBe(0);
    expect(r.totalMinor).toBe(118000);
    expect(r.interState).toBe(false);
  });

  it("charges IGST for inter-state supply", () => {
    const r = calculateGst({ lines: [line()], supplierStateCode: "27", placeOfSupplyStateCode: "29" });
    expect(r.igstMinor).toBe(18000);
    expect(r.cgstMinor + r.sgstMinor).toBe(0);
    expect(r.totalMinor).toBe(118000);
  });

  it("applies discounts before tax", () => {
    const r = calculateGst({ lines: [line({ discountMinor: 10000 })], supplierStateCode: "27", placeOfSupplyStateCode: "27" });
    expect(r.taxableMinor).toBe(90000);
    expect(r.taxMinor).toBe(16200);
    expect(r.totalMinor).toBe(106200);
  });

  it("rounds off to the nearest rupee and records the difference", () => {
    const r = calculateGst({ lines: [line({ qty: 1, unitPriceMinor: 3333 })], supplierStateCode: "27", placeOfSupplyStateCode: "27" });
    // 3333 + 2*300 (round(3333*0.09)=300) = 3933 -> 3900
    expect(r.totalMinor % 100).toBe(0);
    expect(r.totalMinor).toBe(3933 + r.roundOffMinor);
    expect(Math.abs(r.roundOffMinor)).toBeLessThan(50 + 1);
  });

  it("excludes tax from the payable total under reverse charge", () => {
    const r = calculateGst({ lines: [line()], supplierStateCode: "27", placeOfSupplyStateCode: "27", reverseCharge: true });
    expect(r.taxMinor).toBe(18000);
    expect(r.totalMinor).toBe(100000);
  });

  it("produces an HSN summary and uses integers only", () => {
    const r = calculateGst({ lines: [line(), line({ hsn: "9983", gstRateBp: 500 })], supplierStateCode: "27", placeOfSupplyStateCode: "29" });
    expect(r.hsnSummary).toHaveLength(2);
    for (const l of r.lines) expect(Number.isInteger(l.totalMinor)).toBe(true);
  });

  it("rejects invalid input", () => {
    expect(() => calculateGst({ lines: [], supplierStateCode: "27", placeOfSupplyStateCode: "27" })).toThrow();
    expect(() => calculateGst({ lines: [line({ qty: 0 })], supplierStateCode: "27", placeOfSupplyStateCode: "27" })).toThrow();
    expect(() => calculateGst({ lines: [line({ discountMinor: 999999 })], supplierStateCode: "27", placeOfSupplyStateCode: "27" })).toThrow();
    expect(() => calculateGst({ lines: [line({ gstRateBp: 9999 })], supplierStateCode: "27", placeOfSupplyStateCode: "27" })).toThrow();
  });

  it("formats invoice numbers per financial year", () => {
    expect(invoiceNumber("INV", "2025-26", 7)).toBe("INV/2025-26/0007");
  });
});

describe("GSTIN, money, dates", () => {
  it("validates GSTIN checksum", () => {
    const first14 = "27AAPFU0939F1Z";
    const valid = first14 + gstinCheckChar(first14);
    expect(isValidGstin(valid)).toBe(true);
    const bad = first14 + (valid.endsWith("A") ? "B" : "A");
    expect(isValidGstin(bad)).toBe(false);
    expect(isValidGstin("99AAPFU0939F1ZV")).toBe(false);
    expect(isValidGstin("not-a-gstin")).toBe(false);
  });

  it("parses and formats money without floats", () => {
    expect(parseMoneyToMinor("1,234.5")).toBe(123450);
    expect(parseMoneyToMinor("0.07")).toBe(7);
    expect(parseMoneyToMinor("12.345")).toBeNull();
    expect(parseMoneyToMinor("abc")).toBeNull();
    expect(formatMoney(123456789)).toBe("₹12,34,567.89");
  });

  it("computes the Indian financial year and ranges", () => {
    expect(financialYear("2026-03-31").label).toBe("2025-26");
    expect(financialYear("2026-04-01").label).toBe("2026-27");
    expect(resolveRange("last_month", "2026-03-15", 4)).toMatchObject({ from: "2026-02-01", to: "2026-02-28" });
    expect(resolveRange("this_fy", "2026-05-10", 4).from).toBe("2026-04-01");
    expect(resolveRange("this_week", "2026-05-13", 4).from).toBe("2026-05-11");
  });
});

describe("invoice status machine & inventory math", () => {
  it("enforces valid transitions", () => {
    expect(canTransition("draft", "sent")).toBe(true);
    expect(canTransition("draft", "paid")).toBe(false);
    expect(canTransition("paid", "void")).toBe(false);
    expect(() => assertTransition("void", "sent")).toThrow();
    expect(canTransition("overdue", "paid")).toBe(true);
  });

  it("computes weighted-average cost", () => {
    expect(weightedAverageCost(10, 100, 10, 200)).toBe(150);
    expect(weightedAverageCost(0, 100, 5, 300)).toBe(300);
    expect(weightedAverageCost(-3, 100, 5, 300)).toBe(300);
  });
});
