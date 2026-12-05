import Link from "next/link";
import type { ReactNode } from "react";

/** JBizz symbol: a "J" whose hook forms a rising spark, on a glass-like rounded square. */
export function LogoMark({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" role="img" aria-label="JBizz logo" className="shrink-0">
      <defs>
        <linearGradient id="jb-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#4f46e5" />
          <stop offset="1" stopColor="#0d9488" />
        </linearGradient>
      </defs>
      <rect width="40" height="40" rx="11" fill="url(#jb-g)" />
      <path d="M23 9v13.5a6 6 0 0 1-6 6h-1.5" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" />
      <circle cx="28.5" cy="10.5" r="2.6" fill="#fde68a" />
    </svg>
  );
}

export function Logo({ size = 32, href = "/" }: { size?: number; href?: string }) {
  return (
    <Link href={href} className="inline-flex items-center gap-2 no-underline" style={{ color: "var(--jb-text)" }} aria-label="JBizz home">
      <LogoMark size={size} />
      <span className="text-xl font-extrabold tracking-tight">
        J<span style={{ color: "var(--jb-primary)" }}>Bizz</span>
      </span>
    </Link>
  );
}

export function PageHeader({ title, description, actions, crumbs }: { title: string; description?: string; actions?: ReactNode; crumbs?: { label: string; href?: string }[] }) {
  return (
    <header className="mb-5">
      {crumbs && (
        <nav aria-label="Breadcrumb" className="muted mb-1 text-xs">
          {crumbs.map((c, i) => (
            <span key={c.label}>
              {i > 0 && " / "}
              {c.href ? <Link href={c.href}>{c.label}</Link> : c.label}
            </span>
          ))}
        </nav>
      )}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="page-title">{title}</h1>
          {description && <p className="muted mt-1 max-w-2xl text-sm">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
    </header>
  );
}

export type SP = Record<string, string | string[] | undefined>;
export const one = (v: string | string[] | undefined): string | undefined => (Array.isArray(v) ? v[0] : v);

export function Flash({ sp }: { sp: SP }) {
  const ok = one(sp.ok);
  const error = one(sp.error);
  if (!ok && !error) return null;
  return (
    <div role={error ? "alert" : "status"} className={`flash mb-4 ${error ? "flash-error" : "flash-ok"}`}>
      {error ?? ok}
    </div>
  );
}

export function Empty({ title, text, action }: { title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="glass card text-center">
      <p className="text-lg font-semibold">{title}</p>
      {text && <p className="muted mx-auto mt-1 max-w-md text-sm">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Stat({ label, value, hint, tone }: { label: string; value: ReactNode; hint?: ReactNode; tone?: "danger" | "ok" }) {
  return (
    <div className="glass card">
      <div className="stat-label">{label}</div>
      <div className="stat-value" style={tone ? { color: `var(--jb-${tone})` } : undefined}>
        {value}
      </div>
      {hint && <div className="muted mt-1 text-xs">{hint}</div>}
    </div>
  );
}

const TONE: Record<string, string> = {
  paid: "badge-ok", approved: "badge-ok", executed: "badge-ok", converted: "badge-ok",
  overdue: "badge-danger", rejected: "badge-danger", failed: "badge-danger", lost: "badge-danger", void: "badge-danger", denied: "badge-danger",
  sent: "badge-info", partially_paid: "badge-warn", pending: "badge-warn", proposed: "badge-warn", clarify: "badge-warn",
};
export function StatusBadge({ status }: { status: string }) {
  return <span className={`badge ${TONE[status] ?? ""}`}>{status.replace(/_/g, " ")}</span>;
}

export function Field({ label, name, hint, children }: { label: string; name: string; hint?: string; children: ReactNode }) {
  return (
    <div>
      <label className="label" htmlFor={name}>
        {label}
      </label>
      {children}
      {hint && <p className="hint">{hint}</p>}
    </div>
  );
}

export function Pager({ base, page, hasMore, params = {} }: { base: string; page: number; hasMore: boolean; params?: Record<string, string | undefined> }) {
  const href = (p: number) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v) q.set(k, v);
    q.set("page", String(p));
    return `${base}?${q.toString()}`;
  };
  if (page <= 1 && !hasMore) return null;
  return (
    <nav aria-label="Pagination" className="mt-4 flex items-center justify-between text-sm">
      {page > 1 ? <Link className="btn btn-sm" href={href(page - 1)}>← Previous</Link> : <span />}
      <span className="muted">Page {page}</span>
      {hasMore ? <Link className="btn btn-sm" href={href(page + 1)}>Next →</Link> : <span />}
    </nav>
  );
}

export const PAGE_SIZE = 25;
export const pageOf = (sp: SP) => Math.max(1, Number(one(sp.page)) || 1);

export function today10(d: Date | string): string {
  return typeof d === "string" ? d : d.toISOString().slice(0, 10);
}
