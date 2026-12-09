"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api, getToken, SESSION_EVENT, when } from "@/lib/api";
import type { Event } from "@/lib/server";
import { Banner } from "@/components/banner";
import { ExternalTickets } from "@/components/external-tickets";
import { SaleDesk } from "@/components/sale-desk";
import { EventCommunityPhotos } from "@/components/event-community-photos";
import { isExternal } from "@/lib/listing";

/** Private details are never rendered from the anonymous SEO fetch or placed in a shared cache. */
export function CampusEventFallback({ slug }: { slug: string }) {
  const [event, setEvent] = useState<Event | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let request: AbortController | undefined;
    const sync = () => {
      request?.abort();
      setEvent(null);
      const token = getToken();
      setLoading(!!token);
      if (!token) return;
      const active = new AbortController();
      request = active;
      api<Event>(`/api/v1/events/${encodeURIComponent(slug)}`, { cache: "no-store", signal: active.signal })
        .then((e) => {
          if (!active.signal.aborted && getToken() === token && e.status === "published" && e.studentGated) setEvent(e);
        })
        .catch(() => undefined)
        .finally(() => { if (!active.signal.aborted && getToken() === token) setLoading(false); });
    };
    sync();
    window.addEventListener(SESSION_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      request?.abort();
      window.removeEventListener(SESSION_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, [slug]);

  if (loading) return <p role="status">Checking event availability…</p>;
  if (!event || event.slug !== slug) {
    return (
      <section className="card mx-auto max-w-lg space-y-3 p-5">
        <h1 className="font-display text-3xl">Event unavailable</h1>
        <p>It may no longer be listed or may not be available to this account.</p>
        <Link href="/campus" className="text-gold underline">Open Campus</Link>
      </section>
    );
  }
  return (
    <div className="grid gap-8 lg:grid-cols-[1.3fr_.7fr]">
      <section className="space-y-3">
        <Banner src={event.bannerImageUrl} title={event.title} size="hero" />
        <p className="text-gold">{when(event.startDateTime)}</p>
        <h1 className="font-display text-4xl">{event.title}</h1>
        <p className="text-muted">{[event.venueName, event.venueAddress, event.city].filter(Boolean).join(" · ")}</p>
        {event.description && <p className="whitespace-pre-line">{event.description}</p>}
        {!isExternal(event) && event.status === "published" && <EventCommunityPhotos key={event.id} eventId={event.id} />}
      </section>
      <section aria-label="Tickets">
        {isExternal(event) ? <ExternalTickets {...event} sourceNote={event.externalSourceNote} ended={Date.parse(event.endDateTime) < Date.now()} /> : <SaleDesk event={event} />}
      </section>
    </div>
  );
}
