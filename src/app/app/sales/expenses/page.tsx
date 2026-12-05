import type { Metadata } from "next";
import Link from "next/link";
import { setExpenseStatusAction } from "@/app/actions/app";
import { Empty, Flash, PageHeader, Pager, StatusBadge, pageOf, type SP } from "@/components/ui";
import { formatMoney } from "@/lib/money";
import { requireContext } from "@/server/auth/context";
import { listExpenses } from "@/server/domain/queries";
import { can } from "@/server/permissions/matrix";

export const metadata: Metadata = { title: "Expenses" };

export default async function Expenses({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const ctx = await requireContext("sales.read");
  const page = pageOf(sp);
  const { rows, hasMore } = await listExpenses(ctx.org.id, page);
  const approve = can(ctx.role, "expenses.approve");
  return (
    <>
      <PageHeader title="Expenses" description="Record business spending. Staff submissions wait for approval by an accountant or admin." actions={can(ctx.role, "expenses.write") && <Link className="btn btn-primary" href="/app/sales/expenses/new">New expense</Link>} />
      <Flash sp={sp} />
      {rows.length === 0 ? <Empty title="No expenses recorded" text="Add your first expense, or ask JAI: “Add an expense of 2,500 for fuel”." /> : (
        <div className="glass table-wrap"><table className="table"><thead><tr><th>Date</th><th>Category</th><th>Vendor</th><th>Status</th><th className="num">Amount</th><th /></tr></thead>
          <tbody>{rows.map((e) => <tr key={e.id}><td>{e.expenseDate}</td><td>{e.category}<div className="muted text-xs">{e.description}</div></td><td>{e.vendor ?? "—"}</td><td><StatusBadge status={e.status} /></td><td className="num">{formatMoney(e.amountMinor, ctx.org.currency)}</td>
            <td>{approve && e.status === "pending" && <div className="flex gap-1">{(["approved", "rejected"] as const).map((s) => <form key={s} action={setExpenseStatusAction}><input type="hidden" name="expenseId" value={e.id} /><input type="hidden" name="status" value={s} /><button className="btn btn-sm">{s === "approved" ? "Approve" : "Reject"}</button></form>)}</div>}</td></tr>)}</tbody></table></div>
      )}
      <Pager base="/app/sales/expenses" page={page} hasMore={hasMore} />
    </>
  );
}
