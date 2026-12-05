/**
 * Money helpers. All money is stored as integer minor units (paise for INR).
 * Floating-point arithmetic is never used for amounts: parsing works on decimal strings.
 */
export function assertSafeMinor(value: number, label = "amount"): number {
  if (!Number.isSafeInteger(value)) {
    throw new RangeError(`${label} must be a safe integer in minor units`);
  }
  return value;
}

const SYMBOLS: Record<string, string> = { INR: "₹", USD: "$", EUR: "€", GBP: "£", AED: "AED " };

export function formatMoney(minor: number, currency = "INR"): string {
  const sign = minor < 0 ? "-" : "";
  const abs = Math.abs(minor);
  const major = Math.trunc(abs / 100);
  const frac = abs % 100;
  const locale = currency === "INR" ? "en-IN" : "en-US";
  const majorStr = new Intl.NumberFormat(locale).format(major);
  return `${sign}${SYMBOLS[currency] ?? `${currency} `}${majorStr}.${String(frac).padStart(2, "0")}`;
}

/** Parses "1,234.50" / "₹ 99" into minor units. Returns null for invalid input. */
export function parseMoneyToMinor(input: string): number | null {
  const cleaned = input.replace(/[,\s₹]/g, "");
  if (!/^\d{1,13}(\.\d{1,2})?$/.test(cleaned)) return null;
  const [whole, frac = ""] = cleaned.split(".");
  return Number(whole) * 100 + Number((frac + "00").slice(0, 2));
}

/** Integer percentage in basis points (1800 = 18%). Round half up. */
export function applyRateBp(amountMinor: number, rateBp: number): number {
  assertSafeMinor(amountMinor * rateBp, "rate calculation");
  return Math.floor((amountMinor * rateBp + 5000) / 10000);
}

export function formatRateBp(rateBp: number): string {
  const whole = Math.trunc(rateBp / 100);
  const frac = rateBp % 100;
  return frac === 0 ? `${whole}%` : `${whole}.${String(frac).padStart(2, "0").replace(/0$/, "")}%`;
}
