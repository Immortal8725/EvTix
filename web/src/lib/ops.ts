export type Reading = { p95Ms: number; errorRate: number; poolActive: number; poolMax: number; queueWaiting: number; dbMs: number };
export type Limits = { p95Ms: number; errorRate: number; poolShare: number; queueWaiting: number; dbMs: number; warnAt: number };

/** ok / warn / critical, using the same 70% early-warning rule as the server. */
export function level(value: number, limit: number, warnAt = 0.7): "ok" | "warn" | "critical" {
  if (value >= limit) return "critical";
  if (value >= limit * warnAt) return "warn";
  return "ok";
}

export function gauges(r: Reading, l: Limits) {
  const pool = r.poolMax ? r.poolActive / r.poolMax : 0;
  return [
    { label: "Checkout p95", value: `${r.p95Ms} ms`, limit: `${l.p95Ms} ms`, level: level(r.p95Ms, l.p95Ms, l.warnAt) },
    { label: "Server errors", value: `${(r.errorRate * 100).toFixed(1)}%`, limit: `${l.errorRate * 100}%`, level: level(r.errorRate, l.errorRate, l.warnAt) },
    { label: "Database pool", value: `${r.poolActive}/${r.poolMax}`, limit: `${Math.round(l.poolShare * 100)}%`, level: level(pool, l.poolShare, l.warnAt) },
    { label: "People waiting", value: r.queueWaiting.toLocaleString("en-ZA"), limit: l.queueWaiting.toLocaleString("en-ZA"), level: level(r.queueWaiting, l.queueWaiting, l.warnAt) },
    { label: "Database answer", value: `${r.dbMs} ms`, limit: `${l.dbMs} ms`, level: level(r.dbMs, l.dbMs, l.warnAt) },
  ];
}
