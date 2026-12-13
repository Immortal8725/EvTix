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
  const peak = trend ? Math.max(1, ...trend) : 1;
  return (
    <section className="space-y-3 rounded-2xl border border-line bg-surface p-4">
      <div>
        <p className="text-xs font-semibold tracking-widest text-gold uppercase">Organiser data</p>
        <h2 className="font-display text-2xl">{title}</h2>
        <p className="mt-1 text-sm text-muted">{note}</p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {kpis.map((kpi) => (
          <div key={kpi.label} className="rounded-xl bg-raised p-3">
            <p className="text-xs text-muted">{kpi.label}</p>
            <p className="font-display text-3xl">{kpi.value}</p>
          </div>
        ))}
      </div>
      <div className="space-y-2">
        {bars.map((bar) => (
          <div key={bar.label}>
            <div className="flex justify-between text-xs text-muted">
              <span>{bar.label}</span>
              <span>{bar.value}</span>
            </div>
            <div className="mt-1 h-3 overflow-hidden rounded-full bg-bg">
              <div className="h-full rounded-full bg-gold" style={{ width: `${Math.round((bar.value / max) * 100)}%` }} />
            </div>
          </div>
        ))}
      </div>
      {trend && trend.length > 1 && (
        <div>
          <p className="text-xs text-muted">{trendLabel ?? "Trend"}</p>
          <svg viewBox="0 0 120 36" role="img" aria-label={trendLabel ?? "Trend"} className="mt-1 h-16 w-full">
            <polyline
              fill="none"
              stroke="#d4a23a"
              strokeWidth="2"
              points={trend.map((value, index) => `${(index / (trend.length - 1)) * 116 + 2},${34 - (value / peak) * 28}`).join(" ")}
            />
          </svg>
        </div>
      )}
    </section>
  );
}
