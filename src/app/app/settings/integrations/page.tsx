import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import { integrationStatuses } from "@/config/env";
import { requireContext } from "@/server/auth/context";

export const metadata: Metadata = { title: "Integrations" };

export default async function Integrations() {
  await requireContext();
  const list = integrationStatuses();
  return (
    <>
      <PageHeader title="Integrations" description="Status is read from server configuration. Missing credentials are reported honestly — no integration is simulated." />
      <div className="grid gap-3">
        {list.map((i) => (
          <section key={i.key} className="glass card flex flex-wrap items-center justify-between gap-3">
            <div><h2 className="font-bold">{i.label}</h2>{!i.configured && <p className="muted text-sm">Integration requires configuration. Missing: {i.missing.join(", ")}</p>}</div>
            <span className={`badge ${i.configured ? "badge-ok" : "badge-warn"}`}>{i.configured ? "Credentials present" : "Requires configuration"}</span>
          </section>
        ))}
      </div>
      <p className="muted mt-4 text-sm">&ldquo;Credentials present&rdquo; means the environment variables are set; the adapters for these services are part of the roadmap and are not active in this release.</p>
    </>
  );
}
