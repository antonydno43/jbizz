import type { Metadata } from "next";
import { createExpenseAction } from "@/app/actions/app";
import { SubmitButton } from "@/components/submit-button";
import { Field, Flash, PageHeader, type SP } from "@/components/ui";
import { todayInTz } from "@/lib/dates";
import { requireContext } from "@/server/auth/context";

export const metadata: Metadata = { title: "New expense" };

export default async function NewExpense({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const ctx = await requireContext("expenses.write");
  return (
    <>
      <PageHeader title="New expense" crumbs={[{ label: "Expenses", href: "/app/sales/expenses" }, { label: "New" }]} />
      <Flash sp={sp} />
      <form action={createExpenseAction} className="glass card grid max-w-2xl gap-4 md:grid-cols-2">
        <Field label="Category" name="category"><input id="category" name="category" list="cats" required className="input" maxLength={60} /><datalist id="cats">{["Rent", "Fuel", "Salary", "Utilities", "Travel", "Office supplies", "Marketing"].map((c) => <option key={c} value={c} />)}</datalist></Field>
        <Field label="Vendor" name="vendor"><input id="vendor" name="vendor" className="input" maxLength={120} /></Field>
        <Field label="Amount (₹, incl. tax)" name="amount"><input id="amount" name="amount" inputMode="decimal" required className="input" /></Field>
        <Field label="Of which tax (₹)" name="tax"><input id="tax" name="tax" inputMode="decimal" className="input" /></Field>
        <Field label="Date" name="expenseDate"><input id="expenseDate" name="expenseDate" type="date" required defaultValue={todayInTz(ctx.org.timezone)} className="input" /></Field>
        <Field label="Paid by" name="paymentMethod"><select id="paymentMethod" name="paymentMethod" className="input">{["cash", "upi", "card", "bank_transfer"].map((m) => <option key={m} value={m}>{m.replace("_", " ")}</option>)}</select></Field>
        <div className="md:col-span-2"><Field label="Description" name="description"><textarea id="description" name="description" className="input" maxLength={500} /></Field></div>
        <div className="md:col-span-2"><SubmitButton pendingText="Saving…">Save expense</SubmitButton></div>
      </form>
    </>
  );
}
