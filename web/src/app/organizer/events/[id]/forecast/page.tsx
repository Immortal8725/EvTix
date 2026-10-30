"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api, getToken } from "@/lib/api";
import { Button } from "@/components/ui";
import { ALERT_KIND, dayRange, type Forecast } from "@/lib/forecast";

type Prefs = { enabled: boolean; channels: string; sent: { kind: string; channel: string; body: string; at: string }[] };

export default function ForecastPage() {
  const { id } = useParams<{ id: string }>();
  const [f, setF] = useState<Forecast | null>(null);
  const [prefs, setPrefs] = useState<Prefs | null>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (!getToken()) return setErr("Log in as the organiser to see the forecast.");
    api<{ forecast: Forecast }>(`/api/v1/organizer/events/${id}/forecast`).then((r) => setF(r.forecast)).catch((e) => setErr((e as Error).message));
    api<Prefs>(`/api/v1/organizer/events/${id}/alerts`).then(setPrefs).catch(() => {});
  }, [id]);

  async function toggle() {
    if (!prefs) return;
    try {
      setPrefs(await api<Prefs>(`/api/v1/organizer/events/${id}/alerts`, { method: "PUT", body: JSON.stringify({ enabled: !prefs.enabled }) }));
      toast.success(prefs.enabled ? "Alerts paused" : "Alerts on");
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  if (err) return <p className="card p-5 text-sm">{err}</p>;
  return (
    <div className="space-y-6">
      <Link href="/organizer" className="text-sm text-gold">← Dashboard</Link>
      <h1 className="font-display text-3xl">Sell-out forecast and alerts</h1>
      <section className="card space-y-3 p-5">
        <h2 className="font-display text-xl">Forecast</h2>
        {f ? (
          <>
            <p className="text-2xl font-display">{dayRange(f)}</p>
            <p className="text-sm text-paper/75">{f.summary}</p>
            {f.enoughData && (
              <div className="grid gap-3 sm:grid-cols-3 text-sm">
                <p>Selling per day: <strong>{f.ratePerDay.toFixed(1)}</strong> ({f.rateLow.toFixed(1)}–{f.rateHigh.toFixed(1)})</p>
                <p>Projected sold by the event: <strong>{f.projectedSoldPct}%</strong></p>
                <p>{f.sellsOutBeforeEvent ? "On track to sell out 🎉" : "Not on track to sell out yet"}</p>
              </div>
            )}
            <p className="text-xs text-paper/70">Based on the last 7 days of sales, with an 80% range. It is a guide, not a promise.</p>
          </>
        ) : <p className="text-sm text-paper/75">Loading…</p>}
      </section>
      <section className="card space-y-3 p-5">
        <h2 className="font-display text-xl">Alerts</h2>
        {prefs ? (
          <>
            <p className="text-sm text-paper/75">We tell you about sales milestones, slow sales and long gate queues. Sent by {prefs.channels}.</p>
            <Button onClick={toggle}>{prefs.enabled ? "Pause alerts" : "Turn alerts on"}</Button>
            <ul className="divide-y divide-line/40 text-sm">
              {prefs.sent.map((a, i) => (
                <li key={i} className="py-2">
                  <div className="flex justify-between"><strong>{ALERT_KIND[a.kind] ?? a.kind}</strong><span className="text-paper/70">{new Date(a.at).toLocaleString("en-ZA", { timeZone: "Africa/Johannesburg" })} · {a.channel}</span></div>
                  <p className="text-paper/80">{a.body}</p>
                </li>
              ))}
              {!prefs.sent.length && <li className="py-2 text-paper/75">No alerts sent yet.</li>}
            </ul>
          </>
        ) : <p className="text-sm text-paper/75">Loading…</p>}
      </section>
    </div>
  );
}
