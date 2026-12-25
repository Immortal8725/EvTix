"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { api, getToken } from "@/lib/api";
import { OsmMap } from "@/components/osm-map";
import { cityCenter } from "@/lib/nearby";
import { ChevronLeft, MapPin } from "lucide-react";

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

  if (err === "login") return (
    <div className="mx-auto max-w-sm py-10 text-center">
      <p className="font-semibold text-paper">Sign in as an organiser to see where to play</p>
      <Link href="/login?next=/organizer/plan" className="mt-4 inline-flex min-h-10 items-center justify-center rounded-lg bg-action px-6 text-sm font-semibold text-action-fg">Sign in</Link>
    </div>
  );
  if (err) return <p role="alert" className="text-danger">{err}</p>;
  if (!dash) return <p className="py-10 text-center text-sm text-muted">Loading the map…</p>;

  const max = Math.max(1, ...view.cities.map(([, sold]) => sold));

  return (
    <div className="-mx-4 -mt-6 w-auto max-w-3xl md:mx-auto">
      {/* Azantix identity: a slim top bar, a profile-style header, then the map and city list. */}
      <div className="flex min-h-12 items-center gap-1 border-b border-line px-2">
        <Link href="/organizer" aria-label="Back to organiser dashboard" className="inline-flex size-11 items-center justify-center rounded-full hover:bg-input"><ChevronLeft className="size-6" aria-hidden="true" /></Link>
        <p className="text-base font-semibold text-paper">Organiser</p>
      </div>
      <header className="px-4 pb-3 pt-3">
        <div className="flex items-center gap-5">
          <span className="flex size-20 shrink-0 items-center justify-center rounded-full bg-gold p-0.5" aria-hidden="true">
            <span className="flex size-full items-center justify-center rounded-full border-2 border-[var(--bg)] bg-input text-paper"><MapPin className="size-8" /></span>
          </span>
          <div className="flex flex-1 justify-around text-center">
            <p className="text-sm"><span className="block text-lg font-semibold text-paper">{dash.totalSold}</span><span className="text-muted">tickets sold</span></p>
            <p className="text-sm"><span className="block text-lg font-semibold text-paper">{view.cities.length}</span><span className="text-muted">{view.cities.length === 1 ? "city" : "cities"}</span></p>
          </div>
        </div>
        <h1 className="mt-3 text-base font-semibold text-paper">Where to play</h1>
        <p className="text-sm text-muted">City clusters only. No name, number, street, or IP.</p>
      </header>
      <div className="md:px-4">
      <OsmMap
        centerLat={view.heat[0]?.lat ?? -26.2041}
        centerLng={view.heat[0]?.lng ?? 28.0473}
        pins={[]}
        heat={view.heat}
        heightClass="h-80"
      />
      </div>
      <p className="px-4 pt-3 text-sm">
        {view.top
          ? `${view.top[0]} has the most tickets sold. A room in that city catches this crowd.`
          : "No sales yet. The map fills as tickets sell."}
      </p>
      <section className="mx-4 mt-4 overflow-hidden rounded-2xl border border-line bg-card">
        <header className="border-b border-line px-4 py-3">
          <h2 className="text-sm font-semibold text-paper">Sales by city</h2>
        </header>
        <div className="grid grid-cols-2 border-b border-line">
          <div className="border-r border-line px-4 py-3">
            <p className="text-[11px] font-semibold tracking-wide text-muted uppercase">Tickets sold</p>
            <p className="text-2xl font-semibold text-paper">{dash.totalSold}</p>
          </div>
          <div className="px-4 py-3">
            <p className="text-[11px] font-semibold tracking-wide text-muted uppercase">Cities</p>
            <p className="text-2xl font-semibold text-paper">{view.cities.length}</p>
          </div>
        </div>
        <div className="space-y-2 p-4">
          {view.cities.map(([city, sold]) => (
            <div key={city}>
              <div className="flex justify-between text-xs">
                <span>{city}</span>
                <span className="text-muted">{sold}</span>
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
