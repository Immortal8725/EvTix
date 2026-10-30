// Public status page helpers. Each check reports up, degraded or down; the page shows the worst one first.
export type Level = "up" | "degraded" | "down";
export type Check = { name: string; level: Level; detail?: string };

export function levelFrom(ok: boolean, ms: number, slowMs = 1500): Level {
  if (!ok) return "down";
  return ms > slowMs ? "degraded" : "up";
}

export function overall(checks: Check[]): Level {
  if (checks.some((c) => c.level === "down")) return "down";
  if (checks.some((c) => c.level === "degraded")) return "degraded";
  return "up";
}

export function headline(level: Level): string {
  if (level === "up") return "All systems working";
  if (level === "degraded") return "Some systems are slow";
  return "Some systems are down";
}
