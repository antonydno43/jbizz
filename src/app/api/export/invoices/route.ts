import { and, asc, eq, gte, lte } from "drizzle-orm";
import { db } from "@/db";
import { contacts, invoices } from "@/db/schema";
import { getContext } from "@/server/auth/context";
import { writeAudit } from "@/server/domain/audit";
import { can } from "@/server/permissions/matrix";

export const dynamic = "force-dynamic";

/** CSV cells beginning with = + - @ are prefixed to neutralise spreadsheet formula injection. */
const cell = (v: string | number): string => {
  const s = String(v);
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
};
const ISO = /^\d{4}-\d{2}-\d{2}$/;

export async function GET(req: Request) {
  const s = await getContext();
  if (!s?.ctx) return new Response("Unauthorized", { status: 401 });
  const { ctx } = s;
  if (!can(ctx.role, "reports.read")) return new Response("Forbidden", { status: 403 });
  const url = new URL(req.url);
  const from = url.searchParams.get("from");
  const to = url.searchParams.get("to");
  const conds = [eq(invoices.orgId, ctx.org.id)];
  if (from && ISO.test(from)) conds.push(gte(invoices.issueDate, from));
  if (to && ISO.test(to)) conds.push(lte(invoices.issueDate, to));
  const rows = await db.select({ i: invoices, c: contacts.name }).from(invoices).innerJoin(contacts, eq(contacts.id, invoices.contactId)).where(and(...conds)).orderBy(asc(invoices.issueDate)).limit(10000);
  const major = (n: number) => `${Math.trunc(n / 100)}.${String(Math.abs(n % 100)).padStart(2, "0")}`;
  const lines = [["Number", "Customer", "Issue date", "Due date", "Status", "Taxable", "CGST", "SGST", "IGST", "Total", "Paid"].map(cell).join(",")];
  for (const { i, c } of rows) lines.push([i.number, c, i.issueDate, i.dueDate, i.status, major(i.taxableMinor), major(i.cgstMinor), major(i.sgstMinor), major(i.igstMinor), major(i.totalMinor), major(i.paidMinor)].map(cell).join(","));
  await writeAudit(db, { orgId: ctx.org.id, userId: ctx.user.id, action: "export.invoices", entityType: "invoice", metadata: { rows: rows.length } });
  return new Response(lines.join("\r\n"), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="invoices.csv"', "Cache-Control": "no-store" } });
}
