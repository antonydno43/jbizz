export const INVOICE_STATUSES = ["draft", "sent", "partially_paid", "paid", "overdue", "void"] as const;
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];

/** Single source of truth for allowed invoice status transitions (mirrored by a DB constraint on the status set). */
const TRANSITIONS: Record<InvoiceStatus, readonly InvoiceStatus[]> = {
  draft: ["sent", "void"],
  sent: ["partially_paid", "paid", "overdue", "void"],
  partially_paid: ["partially_paid", "paid", "overdue"],
  overdue: ["partially_paid", "paid", "void"],
  paid: [],
  void: [],
};

export function canTransition(from: InvoiceStatus, to: InvoiceStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

export function assertTransition(from: InvoiceStatus, to: InvoiceStatus): void {
  if (!canTransition(from, to)) {
    throw new Error(`Invoice cannot move from "${from}" to "${to}"`);
  }
}

export function statusAfterPayment(totalMinor: number, paidMinor: number): InvoiceStatus {
  return paidMinor >= totalMinor ? "paid" : "partially_paid";
}

export const OPEN_STATUSES: readonly InvoiceStatus[] = ["sent", "partially_paid", "overdue"];
