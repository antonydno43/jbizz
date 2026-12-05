import Link from "next/link";
import type { ReactNode } from "react";
import { signOutAction } from "@/app/actions/auth";
import { MODULES } from "@/config/modules";
import type { AppContext } from "@/server/auth/context";
import { can } from "@/server/permissions/matrix";
import { JaiBar } from "./jai-bar";
import { NavLink } from "./nav-link";
import { OrgSwitcher } from "./org-switcher";
import { ThemeToggle } from "./theme-toggle";
import { Logo } from "./ui";

export function AppShell({ ctx, children }: { ctx: AppContext; children: ReactNode }) {
  const groups = MODULES.map((m) => ({ ...m, items: m.items.filter((i) => can(ctx.role, i.permission)) })).filter((m) => m.items.length);
  const nav = (
    <>
      {groups.map((g) => (
        <div key={g.id}>
          <div className="nav-group">{g.label}</div>
          {g.items.map((i) => (
            <NavLink key={i.href} href={i.href} exact={i.exact}>
              {i.label}
            </NavLink>
          ))}
        </div>
      ))}
    </>
  );
  return (
    <div className="shell">
      <a href="#main" className="skip-link">Skip to content</a>
      <aside className="sidebar" aria-label="Main navigation">
        <div className="px-2 pb-2">
          <Logo size={30} href="/app" />
        </div>
        <nav>{nav}</nav>
      </aside>
      <div className="min-w-0">
        <div className="topbar">
          <details className="mobile-menu relative">
            <summary className="btn btn-sm" aria-label="Open menu" style={{ listStyle: "none" }}>☰</summary>
            <div className="glass absolute left-0 top-10 z-40 max-h-[70vh] w-64 overflow-y-auto p-2" style={{ background: "var(--jb-surface-solid)" }}>
              <nav>{nav}</nav>
            </div>
          </details>
          <OrgSwitcher orgs={ctx.orgs} activeId={ctx.org.id} />
          <form action="/app/search" method="get" role="search" className="hidden flex-1 md:block" style={{ maxWidth: 360 }}>
            <label htmlFor="q" className="sr-only">Search customers, leads, invoices, products, tasks</label>
            <input id="q" name="q" className="input" style={{ minHeight: 36 }} placeholder="Search customers, invoices, products…" maxLength={80} />
          </form>
          <div className="ml-auto flex items-center gap-1">
            <JaiBar />
            <ThemeToggle />
            <details className="relative">
              <summary className="btn btn-sm" style={{ listStyle: "none" }} aria-label="Account menu">{ctx.user.name.slice(0, 1).toUpperCase()}</summary>
              <div className="glass absolute right-0 top-10 z-40 w-60 p-3" style={{ background: "var(--jb-surface-solid)" }}>
                <p className="truncate text-sm font-semibold">{ctx.user.name}</p>
                <p className="muted truncate text-xs">{ctx.user.email}</p>
                <p className="muted mb-2 text-xs">Role: {ctx.role}</p>
                <Link className="nav-link" href="/app/settings/profile">Profile & security</Link>
                <form action={signOutAction}>
                  <button className="nav-link w-full" style={{ background: "none", border: 0, cursor: "pointer" }}>Sign out</button>
                </form>
              </div>
            </details>
          </div>
        </div>
        <main id="main" className="main">
          {children}
        </main>
      </div>
      <nav className="bottom-nav" aria-label="Quick navigation">
        <Link href="/app">Home</Link>
        <Link href="/app/sales/invoices">Invoices</Link>
        <Link href="/app/crm/leads">CRM</Link>
        <Link href="/app/inventory/items">Stock</Link>
        <Link href="/app/jai">JAI</Link>
      </nav>
    </div>
  );
}
