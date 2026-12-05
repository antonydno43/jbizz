import { applyRateBp, assertSafeMinor } from "@/lib/money";

/**
 * Pure GST calculation engine (India). Integer minor units only (paise), rates in basis points.
 *
 * Rules implemented:
 *  - Per-line discount, then tax on the taxable value (gross - discount).
 *  - Place of supply == supplier state  -> CGST + SGST (each half of the rate, round half up).
 *  - Place of supply != supplier state  -> IGST.
 *  - Reverse charge: tax is computed and reported but NOT added to the payable total
 *    (the recipient pays it directly to the government).
 *  - Round-off to the nearest rupee (100 paise), half up.
 */
export type GstLineInput = {
  description: string;
  hsn?: string | null;
  qty: number; // whole units
  unitPriceMinor: number;
  discountMinor?: number;
  gstRateBp: number;
};

export type GstLineResult = {
  description: string;
  hsn: string | null;
  qty: number;
  unitPriceMinor: number;
  gstRateBp: number;
  grossMinor: number;
  discountMinor: number;
  taxableMinor: number;
  cgstMinor: number;
  sgstMinor: number;
  igstMinor: number;
  totalMinor: number;
};

export type HsnSummaryRow = {
  hsn: string;
  gstRateBp: number;
  taxableMinor: number;
  cgstMinor: number;
  sgstMinor: number;
  igstMinor: number;
};

export type GstTotals = {
  lines: GstLineResult[];
  subtotalMinor: number;
  discountMinor: number;
  taxableMinor: number;
  cgstMinor: number;
  sgstMinor: number;
  igstMinor: number;
  taxMinor: number;
  roundOffMinor: number;
  totalMinor: number;
  reverseCharge: boolean;
  interState: boolean;
  hsnSummary: HsnSummaryRow[];
};

export type GstParams = {
  lines: GstLineInput[];
  supplierStateCode: string;
  placeOfSupplyStateCode: string;
  reverseCharge?: boolean;
  roundToRupee?: boolean;
};

export class GstInputError extends Error {}

export function calculateGst(params: GstParams): GstTotals {
  if (params.lines.length === 0) throw new GstInputError("At least one line item is required");
  const interState = params.supplierStateCode !== params.placeOfSupplyStateCode;
  const reverseCharge = params.reverseCharge ?? false;

  const lines: GstLineResult[] = params.lines.map((l, i) => {
    if (!Number.isInteger(l.qty) || l.qty <= 0) throw new GstInputError(`Line ${i + 1}: quantity must be a positive whole number`);
    if (!Number.isInteger(l.unitPriceMinor) || l.unitPriceMinor < 0) throw new GstInputError(`Line ${i + 1}: invalid unit price`);
    if (!Number.isInteger(l.gstRateBp) || l.gstRateBp < 0 || l.gstRateBp > 2800) throw new GstInputError(`Line ${i + 1}: invalid GST rate`);
    const gross = assertSafeMinor(l.qty * l.unitPriceMinor, "line amount");
    const discount = l.discountMinor ?? 0;
    if (!Number.isInteger(discount) || discount < 0 || discount > gross) throw new GstInputError(`Line ${i + 1}: discount must be between 0 and the line amount`);
    const taxable = gross - discount;
    let cgst = 0;
    let sgst = 0;
    let igst = 0;
    if (interState) {
      igst = applyRateBp(taxable, l.gstRateBp);
    } else {
      // Half the rate for each of CGST and SGST: round(taxable * rate / 2 / 10000)
      const half = Math.floor((taxable * l.gstRateBp + 10000) / 20000);
      cgst = half;
      sgst = half;
    }
    const tax = cgst + sgst + igst;
    return {
      description: l.description,
      hsn: l.hsn ?? null,
      qty: l.qty,
      unitPriceMinor: l.unitPriceMinor,
      gstRateBp: l.gstRateBp,
      grossMinor: gross,
      discountMinor: discount,
      taxableMinor: taxable,
      cgstMinor: cgst,
      sgstMinor: sgst,
      igstMinor: igst,
      totalMinor: reverseCharge ? taxable : taxable + tax,
    };
  });

  const sum = (f: (l: GstLineResult) => number) => lines.reduce((a, l) => a + f(l), 0);
  const subtotal = sum((l) => l.grossMinor);
  const discount = sum((l) => l.discountMinor);
  const taxable = sum((l) => l.taxableMinor);
  const cgst = sum((l) => l.cgstMinor);
  const sgst = sum((l) => l.sgstMinor);
  const igst = sum((l) => l.igstMinor);
  const tax = cgst + sgst + igst;
  const exact = taxable + (reverseCharge ? 0 : tax);
  const rounded = params.roundToRupee === false ? exact : Math.floor((exact + 50) / 100) * 100;

  const byKey = new Map<string, HsnSummaryRow>();
  for (const l of lines) {
    const key = `${l.hsn ?? "-"}|${l.gstRateBp}`;
    const row = byKey.get(key) ?? { hsn: l.hsn ?? "-", gstRateBp: l.gstRateBp, taxableMinor: 0, cgstMinor: 0, sgstMinor: 0, igstMinor: 0 };
    row.taxableMinor += l.taxableMinor;
    row.cgstMinor += l.cgstMinor;
    row.sgstMinor += l.sgstMinor;
    row.igstMinor += l.igstMinor;
    byKey.set(key, row);
  }

  return {
    lines,
    subtotalMinor: subtotal,
    discountMinor: discount,
    taxableMinor: taxable,
    cgstMinor: cgst,
    sgstMinor: sgst,
    igstMinor: igst,
    taxMinor: tax,
    roundOffMinor: rounded - exact,
    totalMinor: rounded,
    reverseCharge,
    interState,
    hsnSummary: [...byKey.values()],
  };
}

export function invoiceNumber(prefix: string, fyLabel: string, sequence: number): string {
  return `${prefix}/${fyLabel}/${String(sequence).padStart(4, "0")}`;
}
