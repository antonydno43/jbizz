import type { Metadata } from "next";
import { createItemAction } from "@/app/actions/app";
import { SubmitButton } from "@/components/submit-button";
import { Field, Flash, PageHeader, type SP } from "@/components/ui";
import { GST_RATES_BP } from "@/lib/india";
import { formatRateBp } from "@/lib/money";
import { requireContext } from "@/server/auth/context";

export const metadata: Metadata = { title: "New item" };

export default async function NewItem({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const ctx = await requireContext("inventory.write");
  return (
    <>
      <PageHeader title="New item" crumbs={[{ label: "Items", href: "/app/inventory/items" }, { label: "New" }]} />
      <Flash sp={sp} />
      <form action={createItemAction} className="glass card grid max-w-2xl gap-4 md:grid-cols-2">
        <Field label="SKU" name="sku" hint="Unique per organization. JAI finds products by SKU."><input id="sku" name="sku" required className="input" maxLength={40} style={{ textTransform: "uppercase" }} /></Field>
        <Field label="Name" name="name"><input id="name" name="name" required className="input" maxLength={160} /></Field>
        <Field label="HSN / SAC" name="hsn"><input id="hsn" name="hsn" className="input" maxLength={10} /></Field>
        <Field label="Unit" name="unit"><select id="unit" name="unit" className="input" defaultValue="pcs">{["pcs", "kg", "g", "litre", "metre", "box", "pack", "hour", "service"].map((u) => <option key={u}>{u}</option>)}</select></Field>
        <Field label="Selling price (₹, excl. GST)" name="price"><input id="price" name="price" inputMode="decimal" required className="input" /></Field>
        <Field label="Purchase cost (₹)" name="cost"><input id="cost" name="cost" inputMode="decimal" className="input" /></Field>
        <Field label="GST rate" name="gst"><select id="gst" name="gst" defaultValue={ctx.org.defaultGstBp} className="input">{GST_RATES_BP.map((r) => <option key={r} value={r}>{formatRateBp(r)}</option>)}</select></Field>
        <Field label="Reorder level" name="reorderLevel" hint="Low-stock alerts trigger at or below this."><input id="reorderLevel" name="reorderLevel" inputMode="numeric" defaultValue="0" className="input" /></Field>
        <Field label="Opening stock" name="openingQty" hint="Creates an 'opening' entry in the stock ledger."><input id="openingQty" name="openingQty" inputMode="numeric" defaultValue="0" className="input" /></Field>
        <div className="md:col-span-2"><SubmitButton pendingText="Saving…">Save item</SubmitButton></div>
      </form>
    </>
  );
}
