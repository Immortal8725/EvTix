"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { api, getToken } from "@/lib/api";
import { OsmMap } from "@/components/osm-map";
import { cityCenter } from "@/lib/nearby";

type Dash = {
  totalSold: number;
  events: { id: string; title: string; sold: number; capacity: number; city: string }[];
};

export default function PlanPage() {
  const [dash, setDash] = useState<Dash | null>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (!getToken()) return setErr("login");
    api<Dash>("/api/v1/organizer/dashboard").then(setDash).catch((e) => setErr((e as Error).message));
  }, []);

  const view = useMemo(() => {
    const events = dash?.events ?? [];
    const byCity = new Map<string, number>();
    for (const event of events) {
      const city = event.city?.trim() || "Unknown";
      byCity.set(city, (byCity.get(city) ?? 0) + event.sold);
    }
    const cities = [...byCity.entries()].sort((a, b) => b[1] - a[1]);
    const heat = cities
      .filter(([city]) => city !== "Unknown")
      .map(([city, sold]) => {
        const [lat, lng] = cityCenter(city);
        return { lat, lng, weight: Math.max(1, sold) };
      });
    const top = cities[0];
    return { cities, heat, top };
  }, [dash]);

  if (err === "login") return <Link href="/login?next=/organizer/plan" className="text-gold">Sign in as an organiser</Link>;
  if (err) return <p role="alert" className="text-danger">{err}</p>;
  if (!dash) return <p>Loading the map…</p>;

  const max = Math.max(1, ...view.cities.map(([, sold]) => sold));

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <Link href="/organizer" className="text-sm text-gold">← Organiser</Link>
      <div>
        <p className="text-xs uppercase tracking-[0.2em] text-gold">Organiser</p>
        <h1 className="font-display text-5xl">Where to play</h1>
        <p className="mt-1 text-sm text-paper/70">City clusters only. No name, number, street, or IP.</p>
      </div>
      <OsmMap
        centerLat={view.heat[0]?.lat ?? -26.2041}
        centerLng={view.heat[0]?.lng ?? 28.0473}
        pins={[]}
        heat={view.heat}
        heightClass="h-80"
      />
      <p className="text-sm">
        {view.top
          ? `${view.top[0]} has the most tickets sold. A room in that city catches this crowd.`
          : "No sales yet. The map fills as tickets sell."}
      </p>
      <section className="overflow-hidden rounded-2xl border border-line bg-surface">
        <header className="border-b border-line px-4 py-3">
          <h2 className="font-display text-2xl">Sales by city</h2>
        </header>
        <div className="grid grid-cols-2 border-b border-line">
          <div className="border-r border-line px-4 py-3">
            <p className="text-[11px] font-semibold tracking-wide text-paper/60 uppercase">Tickets sold</p>
            <p className="font-display text-3xl">{dash.totalSold}</p>
          </div>
          <div className="px-4 py-3">
            <p className="text-[11px] font-semibold tracking-wide text-paper/60 uppercase">Cities</p>
            <p className="font-display text-3xl">{view.cities.length}</p>
          </div>
        </div>
        <div className="space-y-2 p-4">
          {view.cities.map(([city, sold]) => (
            <div key={city}>
              <div className="flex justify-between text-xs">
                <span>{city}</span>
                <span className="text-paper/60">{sold}</span>
              </div>
              <div className="mt-1 h-2 overflow-hidden rounded-full bg-input">
                <div className="h-full rounded-full bg-gold" style={{ width: `${Math.round((sold / max) * 100)}%` }} />
              </div>
            </div>
          ))}
          {view.cities.length === 0 && <p className="text-sm text-paper/70">Nothing to chart yet.</p>}
        </div>
      </section>
    </div>
  );
}
