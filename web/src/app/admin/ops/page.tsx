"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui";
import { api, when } from "@/lib/api";
import { gauges, type Limits, type Reading } from "@/lib/ops";

type Dash = {
  reading: Reading;
  limits: Limits;
  readOnly: boolean;
  readOnlyReason: string;
  alerts: { kind: string; level: string; message: string; at: string }[];
  bigOnsales: { id: string; title: string; onsale: { onsaleAt?: string; admitPerMinute: number; queueEnabled: boolean; hotScore?: number } }[];
};

const tone = { ok: "text-success", warn: "text-gold", critical: "text-danger" } as const;

export default function OpsPage() {
  const [d, setD] = useState<Dash | null>(null);
  const load = () => api<Dash>("/api/v1/super/ops/dashboard").then(setD).catch((e) => toast.error(e.message));
  useEffect(() => {
    load();
    const t = setInterval(load, 15_000);
    return () => clearInterval(t);
  }, []);

  async function toggle() {
    if (!d) return;
    try {
      await api("/api/v1/super/ops/read-only", { method: "PUT", body: JSON.stringify({ on: !d.readOnly }) });
      load();
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  if (!d) return <p>Loading ops…</p>;
  return (
    <div className="space-y-6">
      <h1 className="font-display text-4xl">Ops</h1>
      <section aria-labelledby="g" className="grid gap-3 sm:grid-cols-5">
        <h2 id="g" className="sr-only">Live readings</h2>
        {gauges(d.reading, d.limits).map((g) => (
          <div key={g.label} className="card p-4">
            <p className="text-sm text-paper/70">{g.label}</p>
            <p className={`font-display text-3xl ${tone[g.level]}`}>{g.value}</p>
            <p className="text-xs text-paper/70">limit {g.limit} · {g.level}</p>
          </div>
        ))}
      </section>
      <section className="card flex items-center justify-between gap-3 p-4">
        <p>{d.readOnly ? `Read-only mode is ON (${d.readOnlyReason}). Explorers see a friendly notice; the door keeps scanning.` : "Selling normally."}</p>
        <Button variant="ghost" onClick={toggle}>{d.readOnly ? "Resume selling" : "Pause selling (read-only)"}</Button>
      </section>
      <section aria-labelledby="b">
        <h2 id="b" className="font-display text-2xl">Big on-sales</h2>
        <ul className="space-y-2">
          {d.bigOnsales.map((e) => (
            <li key={e.id} className="card p-3 text-sm">
              <b>{e.title}</b> · {e.onsale.onsaleAt ? when(e.onsale.onsaleAt) : "now"} · {e.onsale.admitPerMinute}/min ·{" "}
              {e.onsale.queueEnabled ? "room open" : "room not open yet"}
              {e.onsale.hotScore != null ? ` · forecast ${e.onsale.hotScore}` : ""}
            </li>
          ))}
          {!d.bigOnsales.length && <li className="text-paper/70">None scheduled.</li>}
        </ul>
      </section>
      <section aria-labelledby="a">
        <h2 id="a" className="font-display text-2xl">Alerts</h2>
        <ul className="space-y-2">
          {d.alerts.map((a, i) => (
            <li key={i} className="card p-3 text-sm">
              <span className={a.level === "critical" ? "text-danger" : "text-gold"}>{a.level.toUpperCase()}</span> · {when(a.at)} · {a.message}
            </li>
          ))}
          {!d.alerts.length && <li className="text-paper/70">No alerts. All quiet.</li>}
        </ul>
      </section>
    </div>
  );
}
