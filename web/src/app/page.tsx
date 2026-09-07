"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { api, zar, when } from "@/lib/api";
import { Badge } from "@/components/ui";

type EventCard = {
  id: string;
  slug: string;
  title: string;
  city: string;
  venueName: string;
  startDateTime: string;
  category: string;
  bannerImageUrl?: string;
  soldOut: boolean;
  ticketTypes: { price: number; soldOut: boolean }[];
};

const CATS = ["all", "nightlife", "music", "religious", "community", "sports"];

export default function HomePage() {
  const [events, setEvents] = useState<EventCard[]>([]);
  const [cat, setCat] = useState("all");
  const [q, setQ] = useState("");
  const [err, setErr] = useState("");

  useEffect(() => {
    api<{ events: EventCard[] }>("/api/v1/events")
      .then((d) => setEvents(d.events))
      .catch((e) => setErr(e.message));
  }, []);

  const filtered = useMemo(
    () =>
      events.filter((e) => (cat === "all" || e.category === cat) && e.title.toLowerCase().includes(q.toLowerCase())),
    [events, cat, q],
  );

  return (
    <div className="space-y-10">
      <section className="grid gap-8 md:grid-cols-[1.2fr_.8fr] md:items-end">
        <div>
          <p className="text-xs uppercase tracking-[0.28em] text-gold">South African event tickets</p>
          <h1 className="mt-3 max-w-3xl font-display text-5xl leading-[0.95] md:text-7xl">
            Get in. Even when the tower goes down.
          </h1>
          <p className="mt-5 max-w-xl text-paper/70">
            Sell GA, VIP and Early Bird. Take card, Instant EFT and SnapScan. Deliver tickets on WhatsApp.
            Scan offline at the gate. Pay organisers in 24 hours.
          </p>
        </div>
        <div className="card p-5 text-sm text-paper/75">
          <p className="font-display text-xl text-paper">MVP that actually sells tickets</p>
          <ul className="mt-3 space-y-1.5">
            <li>Atomic holds so you cannot oversell</li>
            <li>Rotating QR + duplicate-scan block</li>
            <li>Split the bill with the group</li>
            <li>Waitlist when a payment fails</li>
          </ul>
        </div>
      </section>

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

      {err && <p className="text-ember">{err}</p>}
      {filtered.length === 0 && !err && <p className="text-paper/60">No events in this filter. Try another city or category.</p>}

      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {filtered.map((e) => {
          const from = e.ticketTypes.filter((t) => !t.soldOut).map((t) => Number(t.price));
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
    </div>
  );
}
