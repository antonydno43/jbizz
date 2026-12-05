/** Timezone-aware calendar helpers operating on ISO date strings (YYYY-MM-DD). Timestamps are stored in UTC. */

export function todayInTz(tz: string, now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

function parseIso(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}
function toIso(d: Date): string {
  return d.toISOString().slice(0, 10);
}
const pad = (n: number) => String(n).padStart(2, "0");

export function addDays(iso: string, n: number): string {
  const d = parseIso(iso);
  d.setUTCDate(d.getUTCDate() + n);
  return toIso(d);
}
export function dayOfWeek(iso: string): number {
  return parseIso(iso).getUTCDay();
}
export function startOfWeek(iso: string): string {
  return addDays(iso, -((dayOfWeek(iso) + 6) % 7));
}
export function startOfMonth(iso: string): string {
  return `${iso.slice(0, 8)}01`;
}
export function addMonthsFirst(iso: string, n: number): string {
  const [y, m] = iso.split("-").map(Number);
  return toIso(new Date(Date.UTC(y, m - 1 + n, 1)));
}
export function endOfMonth(iso: string): string {
  return addDays(addMonthsFirst(iso, 1), -1);
}
export function daysBetween(a: string, b: string): number {
  return Math.round((parseIso(b).getTime() - parseIso(a).getTime()) / 86400000);
}

export function financialYear(iso: string, startMonth = 4): { label: string; start: string; end: string } {
  const [y, m] = iso.split("-").map(Number);
  const startYear = m >= startMonth ? y : y - 1;
  const start = `${startYear}-${pad(startMonth)}-01`;
  const label = startMonth === 1 ? String(startYear) : `${startYear}-${pad((startYear + 1) % 100)}`;
  return { label, start, end: addDays(addMonthsFirst(start, 12), -1) };
}

export const RANGE_PRESETS = [
  "today",
  "yesterday",
  "this_week",
  "last_week",
  "this_month",
  "last_month",
  "this_quarter",
  "this_fy",
  "custom",
] as const;
export type RangePreset = (typeof RANGE_PRESETS)[number];
export type DateRange = { from: string; to: string; label: string };

export function resolveRange(
  preset: RangePreset,
  today: string,
  fyStartMonth: number,
  custom?: { from?: string; to?: string },
): DateRange {
  switch (preset) {
    case "today":
      return { from: today, to: today, label: "Today" };
    case "yesterday": {
      const y = addDays(today, -1);
      return { from: y, to: y, label: "Yesterday" };
    }
    case "this_week":
      return { from: startOfWeek(today), to: today, label: "This week" };
    case "last_week": {
      const s = addDays(startOfWeek(today), -7);
      return { from: s, to: addDays(s, 6), label: "Last week" };
    }
    case "last_month": {
      const s = addMonthsFirst(today, -1);
      return { from: s, to: endOfMonth(s), label: "Last month" };
    }
    case "this_quarter": {
      const m = Number(today.slice(5, 7));
      const qStartMonth = Math.floor((m - 1) / 3) * 3 + 1;
      return { from: `${today.slice(0, 4)}-${pad(qStartMonth)}-01`, to: today, label: "This quarter" };
    }
    case "this_fy":
      return { from: financialYear(today, fyStartMonth).start, to: today, label: "This financial year" };
    case "custom": {
      const iso = /^\d{4}-\d{2}-\d{2}$/;
      const from = custom?.from && iso.test(custom.from) ? custom.from : startOfMonth(today);
      const to = custom?.to && iso.test(custom.to) ? custom.to : today;
      return from <= to ? { from, to, label: `${from} → ${to}` } : { from: to, to: from, label: `${to} → ${from}` };
    }
    case "this_month":
    default:
      return { from: startOfMonth(today), to: today, label: "This month" };
  }
}

export function previousRange(r: DateRange): DateRange {
  const len = daysBetween(r.from, r.to) + 1;
  return { from: addDays(r.from, -len), to: addDays(r.from, -1), label: "Previous period" };
}
