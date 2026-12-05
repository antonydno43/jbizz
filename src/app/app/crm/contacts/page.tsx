import type { Metadata } from "next";
import Link from "next/link";
import { Empty, Flash, PageHeader, Pager, one, pageOf, type SP } from "@/components/ui";
import { requireContext } from "@/server/auth/context";
import { listContacts } from "@/server/domain/queries";
import { can } from "@/server/permissions/matrix";

export const metadata: Metadata = { title: "Contacts" };

export default async function Contacts({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const ctx = await requireContext("crm.read");
  const q = one(sp.q);
  const page = pageOf(sp);
  const { rows, hasMore } = await listContacts(ctx.org.id, { q, page });
  return (
    <>
      <PageHeader title="Contacts & customers" description="Everyone you do business with. Duplicate emails and phone numbers are blocked." actions={can(ctx.role, "crm.write") && <Link className="btn btn-primary" href="/app/crm/contacts/new">New contact</Link>} />
      <Flash sp={sp} />
      <form className="mb-4 flex gap-2" role="search"><label className="sr-only" htmlFor="q">Search contacts</label><input id="q" name="q" defaultValue={q} placeholder="Search name, email, phone…" className="input" style={{ maxWidth: 320 }} /><button className="btn">Search</button></form>
      {rows.length === 0 ? (
        <Empty title={q ? "No matches" : "No contacts yet"} text="Add customers to start invoicing them." action={can(ctx.role, "crm.write") ? <Link className="btn btn-primary" href="/app/crm/contacts/new">Add contact</Link> : undefined} />
      ) : (
        <div className="glass table-wrap">
          <table className="table">
            <thead><tr><th>Name</th><th>Company</th><th>Phone</th><th>Email</th><th>GSTIN</th></tr></thead>
            <tbody>{rows.map((c) => <tr key={c.id}><td><Link href={`/app/crm/contacts/${c.id}`}>{c.name}</Link></td><td>{c.companyName ?? "—"}</td><td>{c.phone ?? "—"}</td><td>{c.email ?? "—"}</td><td>{c.gstin ?? "—"}</td></tr>)}</tbody>
          </table>
        </div>
      )}
      <Pager base="/app/crm/contacts" page={page} hasMore={hasMore} params={{ q }} />
    </>
  );
}
