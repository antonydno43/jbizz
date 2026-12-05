/** Deterministic daily/period briefing text (pure). Never changes financial records. */
export type BriefingInput = {
  rangeLabel: string;
  salesMinor: number;
  prevSalesMinor: number;
  collectedMinor: number;
  pendingMinor: number;
  overdueMinor: number;
  overdueCount: number;
  newLeads: number;
  lowStockCount: number;
  openTasks: number;
};

export function composeBriefing(m: BriefingInput, fmt: (minor: number) => string): string[] {
  const lines: string[] = [];
  let trend = "no earlier sales to compare with";
  if (m.prevSalesMinor > 0) {
    const pct = Math.round(((m.salesMinor - m.prevSalesMinor) * 100) / m.prevSalesMinor);
    trend = pct === 0 ? "flat versus the previous period" : `${pct > 0 ? "up" : "down"} ${Math.abs(pct)}% versus the previous period`;
  }
  lines.push(`${m.rangeLabel}: sales ${fmt(m.salesMinor)} (${trend}); collected ${fmt(m.collectedMinor)}.`);
  lines.push(m.overdueCount > 0 ? `${m.overdueCount} overdue invoice(s) worth ${fmt(m.overdueMinor)} need attention.` : "No overdue invoices.");
  lines.push(`${fmt(m.pendingMinor)} is pending in total receivables.`);
  if (m.newLeads > 0) lines.push(`${m.newLeads} new lead(s) arrived in this period.`);
  if (m.lowStockCount > 0) lines.push(`${m.lowStockCount} item(s) are at or below their reorder level.`);
  if (m.openTasks > 0) lines.push(`${m.openTasks} open task(s) on your list.`);
  return lines;
}
