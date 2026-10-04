"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { api, getToken, when } from "@/lib/api";

type Nearby = {
  slug: string;
  title: string;
  city: string;
  place?: string;
  venueName?: string;
  activity?: string;
  admission?: string;
  startDateTime: string;
};

export default function NearbyPage() {
  const [events, setEvents] = useState<Nearby[] | null>(null);

  useEffect(() => {
    if (!getToken()) {
      setEvents([]);
      return;
    }
    api<{ events: Nearby[] }>("/api/v1/campus/nearby")
      .then((r) => setEvents(r.events))
      .catch((e) => {
        toast.error(e.message);
        setEvents([]);
      });
  }, []);

  return (
    <div className="day mx-auto max-w-2xl space-y-5 p-6">
      <p className="text-xs uppercase tracking-[0.2em] text-ink/70">Your city</p>
      <h1 className="font-display text-5xl">Nearby activities</h1>
      <p>Soccer, drama, singing, and the other activities you picked, at places in the city you set. Free events are a claim. Paid events use checkout.</p>
      {!getToken() && (
        <p>
          <Link href="/login" className="font-semibold underline">
            Sign in
          </Link>{" "}
          and verify a university email first.
        </p>
      )}
      {events === null && <p>Looking up activities…</p>}
      {events?.length === 0 && getToken() && (
        <p>Nothing matches yet. Set your city and activities on the campus page.</p>
      )}
      <div className="space-y-3">
        {events?.map((event) => (
          <Link key={event.slug} href={`/events/${event.slug}`} className="card block p-4">
            <p className="text-xs uppercase tracking-[0.16em] text-ink/60">{event.activity}</p>
            <h2 className="font-display text-3xl">{event.title}</h2>
            <p className="text-sm">
              {event.place || event.venueName} · {event.city} · {when(event.startDateTime)}
            </p>
            <p className="mt-2 text-sm font-semibold">
              {event.admission === "free" ? "Free" : event.admission === "free-and-paid" ? "Free and paid" : "Paid"}
            </p>
          </Link>
        ))}
      </div>
    </div>
  );
}
