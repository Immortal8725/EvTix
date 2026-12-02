import { headline, levelFrom, overall, type Check } from "@/lib/status";

export const dynamic = "force-dynamic";
export const metadata = { title: "Status · Azantix", robots: { index: false, follow: true } };

async function probe(name: string, url: string): Promise<Check> {
  const t = Date.now();
  try {
    const r = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(4000) });
    const ms = Date.now() - t;
    return { name, level: levelFrom(r.ok, ms), detail: `${ms} ms` };
  } catch {
    return { name, level: "down", detail: "No answer" };
  }
}

const dot = { up: "bg-success", degraded: "bg-gold", down: "bg-danger" } as const;

export default async function StatusPage() {
  const api = (process.env.API_INTERNAL_URL || "http://127.0.0.1:18080").replace(/\/$/, "");
  const checks: Check[] = [
    { name: "Website", level: "up" },
    await probe("Tickets and checkout (API)", `${api}/health`),
    await probe("Events list", `${api}/api/v1/events?size=1`),
  ];
  const level = overall(checks);
  return (
    <article className="mx-auto max-w-2xl space-y-6">
      <p className="text-xs uppercase tracking-[0.2em] text-gold">Status</p>
      <h1 className="font-display text-5xl" data-testid="status-headline">{headline(level)}</h1>
      <ul className="card divide-y divide-white/10">
        {checks.map((c) => (
          <li key={c.name} className="flex items-center justify-between p-4 text-sm">
            <span className="flex items-center gap-3">
              <span className={`h-2.5 w-2.5 rounded-full ${dot[c.level]}`} aria-hidden />
              {c.name}
            </span>
            <span className="text-paper/70">{c.level === "up" ? "Working" : c.level === "degraded" ? "Slow" : "Down"}{c.detail ? ` · ${c.detail}` : ""}</span>
          </li>
        ))}
      </ul>
      <p className="text-sm text-paper/70">Checked {new Date().toLocaleString("en-ZA", { timeZone: "Africa/Johannesburg" })} (SAST). Machine-readable: <a className="underline" href="/health">/health</a>.</p>
    </article>
  );
}
