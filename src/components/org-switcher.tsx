"use client";

import { useRef } from "react";
import { switchOrgAction } from "@/app/actions/app";

export function OrgSwitcher({ orgs, activeId }: { orgs: { id: string; name: string }[]; activeId: string }) {
  const form = useRef<HTMLFormElement>(null);
  return (
    <form ref={form} action={switchOrgAction}>
      <label className="sr-only" htmlFor="orgId">
        Organization
      </label>
      <select id="orgId" name="orgId" defaultValue={activeId} className="input" style={{ minHeight: 36, padding: "0 0.5rem", fontWeight: 600 }} onChange={() => form.current?.requestSubmit()}>
        {orgs.map((o) => (
          <option key={o.id} value={o.id}>
            {o.name}
          </option>
        ))}
      </select>
    </form>
  );
}
