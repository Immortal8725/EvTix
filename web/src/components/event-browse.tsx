"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { zar, when } from "@/lib/api";
import type { Event } from "@/lib/server";
import { Badge } from "@/components/ui";

const CATS = ["all", "nightlife", "music", "religious", "community", "sports"];

export function EventBrowse({ events }: { events: Event[] }) {
  const [cat, setCat] = useState("all");
  const [q, setQ] = useState("");
  const filtered = useMemo(
    () =>
      events.filter(
        (e) => (cat === "all" || e.category === cat) && e.title.toLowerCase().includes(q.toLowerCase()),
      ),
    [events, cat, q],
  );

  return (
    <>
      <div className="flex flex-col gap-3 md:flex-row md:items-center">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search Amapiano, Soweto, Wits…"
          className="w-full rounded-full border border-[var(--line)] bg-black/30 px-5 py-3 outline-none focus:border-gold/70"
        />
        <div className="flex gap-2 overflow-auto">
          {CATS.map((c) => (
            <button
              key={c}
              onClick={() => setCat(c)}
              className={`whitespace-nowrap rounded-full px-3 py-1.5 text-sm ${cat === c ? "bg-gold text-ink" : "border border-[var(--line)]"}`}
            >
              {c}
            </button>
          ))}
        </div>
      </div>
      {filtered.length === 0 && (
        <p className="text-paper/60">No events in this filter. Try another city or category.</p>
      )}
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {filtered.map((e) => {
          const from = (e.ticketTypes || []).filter((t) => !t.soldOut).map((t) => Number(t.price));
          return (
            <Link key={e.id} href={`/events/${e.slug}`} className="card overflow-hidden hover:border-gold/40">
              <div className="relative h-44 bg-black/40">
                {e.bannerImageUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={e.bannerImageUrl} alt="" className="h-full w-full object-cover" />
                )}
                <div className="absolute left-3 top-3 flex gap-2">
                  <Badge>{e.category}</Badge>
                  {e.soldOut && <Badge tone="ember">Sold out</Badge>}
                </div>
              </div>
              <div className="space-y-1 p-4">
                <p className="text-xs text-gold">{when(e.startDateTime)}</p>
                <h2 className="font-display text-2xl leading-tight">{e.title}</h2>
                <p className="text-sm text-paper/60">
                  {e.venueName} · {e.city}
                </p>
                <p className="pt-2 text-sm font-semibold">{from.length ? `From ${zar(Math.min(...from))}` : "Waitlist"}</p>
              </div>
            </Link>
          );
        })}
      </div>
    </>
  );
}
