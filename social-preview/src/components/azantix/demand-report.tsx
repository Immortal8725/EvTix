const COLORS = ["#d4a23a", "#e8c36a", "#a89b8c", "#6b5e50"];

export function DemandReport({
  title,
  note,
  kpis,
  bars,
  trend,
  trendLabel,
}: {
  title: string;
  note: string;
  kpis: { label: string; value: string }[];
  bars: { label: string; value: number }[];
  trend?: number[];
  trendLabel?: string;
}) {
  const max = Math.max(1, ...bars.map((bar) => bar.value));
  const total = bars.reduce((sum, bar) => sum + bar.value, 0) || 1;
  const peak = trend ? Math.max(1, ...trend) : 1;
  const ring = 2 * Math.PI * 15.5;
  let drawn = 0;

  return (
    <section className="overflow-hidden rounded-2xl border border-line bg-surface">
      <header className="border-b border-line px-4 py-3">
        <h2 className="font-display text-2xl leading-none">{title}</h2>
        <p className="mt-1 text-sm text-muted">{note}</p>
      </header>

      <div className="grid grid-cols-2 border-b border-line sm:grid-cols-4">
        {kpis.map((kpi) => (
          <div key={kpi.label} className="border-line px-4 py-3 odd:border-r sm:border-r sm:last:border-r-0">
            <p className="text-[11px] font-semibold tracking-wide text-muted uppercase">{kpi.label}</p>
            <p className="font-display text-3xl leading-tight">{kpi.value}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-4 p-4 sm:grid-cols-[auto_1fr]">
        <div className="flex items-center gap-3">
          <svg viewBox="0 0 44 44" className="size-24 shrink-0" role="img" aria-label={`Mix for ${title}`}>
            <circle cx="22" cy="22" r="15.5" fill="none" stroke="#2e2820" strokeWidth="7" />
            {bars.map((bar, index) => {
              const length = (bar.value / total) * ring;
              const node = (
                <circle
                  key={bar.label}
                  cx="22"
                  cy="22"
                  r="15.5"
                  fill="none"
                  stroke={COLORS[index % COLORS.length]}
                  strokeWidth="7"
                  strokeDasharray={`${length} ${ring - length}`}
                  strokeDashoffset={ring * 0.25 - drawn}
                  strokeLinecap="butt"
                />
              );
              drawn += length;
              return node;
            })}
          </svg>
          <ul className="space-y-1 text-xs">
            {bars.map((bar, index) => (
              <li key={bar.label} className="flex items-center gap-2">
                <span className="size-2 rounded-full" style={{ background: COLORS[index % COLORS.length] }} />
                <span className="text-muted">{bar.label}</span>
                <span className="font-semibold">{Math.round((bar.value / total) * 100)}%</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="space-y-2">
          {bars.map((bar, index) => (
            <div key={bar.label}>
              <div className="flex justify-between text-xs">
                <span>{bar.label}</span>
                <span className="text-muted">{bar.value}</span>
              </div>
              <div className="mt-1 h-2 overflow-hidden rounded-full bg-bg">
                <div className="h-full rounded-full" style={{ width: `${Math.round((bar.value / max) * 100)}%`, background: COLORS[index % COLORS.length] }} />
              </div>
            </div>
          ))}
        </div>
      </div>

      {trend && trend.length > 1 && (
        <div className="border-t border-line px-4 py-3">
          <p className="text-[11px] font-semibold tracking-wide text-muted uppercase">{trendLabel ?? "Trend"}</p>
          <svg viewBox="0 0 120 40" role="img" aria-label={trendLabel ?? "Trend"} className="mt-2 h-20 w-full">
            <polygon
              fill="#d4a23a"
              opacity="0.18"
              points={`2,36 ${trend.map((value, index) => `${(index / (trend.length - 1)) * 116 + 2},${36 - (value / peak) * 28}`).join(" ")} 118,36`}
            />
            <polyline
              fill="none"
              stroke="#e8c36a"
              strokeWidth="1.6"
              points={trend.map((value, index) => `${(index / (trend.length - 1)) * 116 + 2},${36 - (value / peak) * 28}`).join(" ")}
            />
          </svg>
        </div>
      )}
    </section>
  );
}
