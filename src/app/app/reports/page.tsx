import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/ui";
import { requireContext } from "@/server/auth/context";

export const metadata: Metadata = { title: "Reports" };
const REPORTS = [
  ["/app/reports/sales", "Sales report", "Invoiced sales by day with period comparison."],
  ["/app/reports/receivables", "Receivables ageing", "Who owes you, bucketed by days overdue."],
  ["/app/sales/tax-summary", "GST summary", "Output tax by HSN and rate."],
  ["/app/inventory/valuation", "Stock valuation", "Weighted-average value of inventory."],
  ["/app/inventory/stock-movements", "Stock movements", "The append-only stock ledger."],
  ["/api/export/invoices", "Export invoices (CSV)", "Download all invoices. Exports are audited."],
];

export default async function Reports() {
  await requireContext("reports.read");
  return (
    <>
      <PageHeader title="Report centre" description="Reports use live data. Scheduled reports, PDF output and custom reports are planned." />
      <div className="grid-cards">{REPORTS.map(([href, t, d]) => <Link key={href} href={href} className="glass card no-underline" style={{ color: "var(--jb-text)" }}><h2 className="font-bold">{t}</h2><p className="muted mt-1 text-sm">{d}</p></Link>)}</div>
    </>
  );
}
