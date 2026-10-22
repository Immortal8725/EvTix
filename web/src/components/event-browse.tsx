"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { money, when } from "@/lib/api";
import type { Event } from "@/lib/server";
import { Badge } from "@/components/ui";
import { browse, CATS, filtersOn, PLACES } from "@/lib/browse";

export function EventBrowse({ events }: { events: Event[] }) {
  const [cat, setCat] = useState("all");
  const [place, setPlace] = useState("all");
  const [q, setQ] = useState("");
  const filtered = useMemo(() => browse(events, place, cat, q), [events, cat, q, place]);
  const clear = () => {
    setCat("all");
    setPlace("all");
    setQ("");
  };

  return (
    <>
      <div className="flex flex-col gap-3">
        <Link href="/campus/nearby" className="text-sm font-semibold text-gold">
          Nearby map
        </Link>
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search amapiano, Pretoria, TUT…"
          aria-label="Search events"
          className="w-full rounded-full border border-[var(--line)] bg-input px-5 py-3 outline-none focus:border-gold/70"
        />
        <div className="chip-row" role="group" aria-label="Where">
          {PLACES.map((p) => (
            <button
              key={p.id}
              onClick={() => setPlace(p.id)}
              aria-pressed={place === p.id}
              className={`chip ${place === p.id ? "bg-gold text-ink border-gold" : ""}`}
            >
              {p.label}
            </button>
          ))}
        </div>
        <div className="chip-row" role="group" aria-label="What">
          {CATS.map((c) => (
            <button
              key={c.id}
              onClick={() => setCat(c.id)}
              aria-pressed={cat === c.id}
              className={`chip ${cat === c.id ? "bg-paper text-ink border-paper" : ""}`}
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>
      {filtered.length === 0 && (
        <div className="card space-y-3 p-6 text-center">
          <p className="font-display text-2xl">Nothing here yet</p>
          <p className="text-paper/70">
            {filtersOn(place, cat, q) ? "No events match these filters. Try another city or category." : "New events are on the way. Check back soon."}
          </p>
          {filtersOn(place, cat, q) && (
            <button onClick={clear} className="rounded-full bg-gold px-5 py-2 font-semibold text-ink">Clear filters</button>
          )}
        </div>
      )}
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {filtered.map((e) => {
          const from = (e.ticketTypes || []).filter((t) => !t.soldOut).map((t) => Number(t.price));
          const cur = e.currency || "ZAR";
          return (
            <Link key={e.id} href={`/events/${e.slug}`} className="card overflow-hidden hover:border-gold/40">
              <div className="relative h-44 bg-black/40">
                {e.bannerImageUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={e.bannerImageUrl} alt="" className="h-full w-full object-cover" />
                )}
                <div className="absolute left-3 top-3 flex flex-wrap gap-2">
                  <Badge>{e.category}</Badge>
                  {e.country && e.country !== "ZA" && <Badge tone="moss">{e.country}</Badge>}
                  {e.campus && <Badge tone="mute">{e.campus}</Badge>}
                  {e.soldOut && <Badge tone="danger">Sold out</Badge>}
                </div>
              </div>
              <div className="space-y-1 p-4">
                <p className="text-xs text-gold">{when(e.startDateTime)}</p>
                <h2 className="font-display text-2xl leading-tight">{e.title}</h2>
                <p className="text-sm text-paper/70">
                  {e.venueName} · {e.city}
                </p>
                <p className="pt-2 text-sm font-semibold">
                  {from.length ? (Math.min(...from) === 0 ? "Free" : `From ${money(Math.min(...from), cur)}`) : "Waitlist"}
                </p>
              </div>
            </Link>
          );
        })}
      </div>
    </>
  );
}
