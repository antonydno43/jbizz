/** Lightweight, accessible SVG charts (server-rendered, real data only). */
export function BarChart({ data, format, label }: { data: { label: string; value: number }[]; format: (n: number) => string; label: string }) {
  if (data.length === 0) return <p className="muted text-sm">No data in this period.</p>;
  const max = Math.max(...data.map((d) => d.value), 1);
  const w = 100 / data.length;
  return (
    <figure>
      <svg viewBox="0 0 100 44" role="img" aria-label={label} className="w-full" preserveAspectRatio="none" style={{ height: 160 }}>
        {data.map((d, i) => {
          const h = Math.max(0.8, (d.value / max) * 38);
          return (
            <g key={d.label}>
              <title>{`${d.label}: ${format(d.value)}`}</title>
              <rect x={i * w + w * 0.15} y={40 - h} width={w * 0.7} height={h} rx={0.8} fill="var(--jb-primary)" opacity={0.85} />
            </g>
          );
        })}
        <line x1="0" y1="40.5" x2="100" y2="40.5" stroke="var(--jb-border-strong)" strokeWidth="0.3" />
      </svg>
      <figcaption className="muted mt-1 flex justify-between text-xs">
        <span>{data[0].label}</span>
        <span>peak {format(max)}</span>
        <span>{data[data.length - 1].label}</span>
      </figcaption>
    </figure>
  );
}

export function HBars({ rows, format }: { rows: { label: string; value: number }[]; format: (n: number) => string }) {
  if (rows.length === 0) return <p className="muted text-sm">No data in this period.</p>;
  const max = Math.max(...rows.map((r) => r.value), 1);
  return (
    <ul className="space-y-2">
      {rows.map((r) => (
        <li key={r.label} className="text-sm">
          <div className="flex justify-between gap-2">
            <span className="truncate">{r.label}</span>
            <span className="num font-semibold">{format(r.value)}</span>
          </div>
          <div className="mt-1 h-2 rounded-full" style={{ background: "var(--jb-surface-sunken)" }}>
            <div className="h-2 rounded-full" style={{ width: `${Math.max(3, (r.value / max) * 100)}%`, background: "var(--jb-secondary)" }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
