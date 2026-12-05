import type { Metadata } from "next";
import Link from "next/link";
import { Empty, PageHeader, one, type SP } from "@/components/ui";
import { requireContext } from "@/server/auth/context";
import { globalSearch } from "@/server/domain/queries";

export const metadata: Metadata = { title: "Search" };

export default async function Search({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const ctx = await requireContext();
  const q = (one(sp.q) ?? "").trim().slice(0, 80);
  const results = q.length >= 2 ? await globalSearch(ctx.org.id, ctx.role, q) : [];
  return (
    <>
      <PageHeader title="Search" description="Searches only records you are allowed to see in this organization." />
      <form className="mb-4 flex gap-2" role="search"><label className="sr-only" htmlFor="q">Search</label><input id="q" name="q" defaultValue={q} className="input" style={{ maxWidth: 360 }} maxLength={80} autoFocus /><button className="btn btn-primary">Search</button></form>
      {q.length < 2 ? <p className="muted text-sm">Type at least 2 characters.</p> : results.length === 0 ? <Empty title="No results" text={`Nothing matches “${q}”.`} /> : (
        <ul className="glass divide-y">{results.map((r, i) => <li key={i} className="flex items-center gap-3 p-3 text-sm"><span className="badge">{r.type}</span><Link href={r.href}>{r.label}</Link><span className="muted">{r.sub}</span></li>)}</ul>
      )}
    </>
  );
}
