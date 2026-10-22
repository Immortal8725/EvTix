"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";

type Lineup = { artists: { id: string; name: string; slug: string; verified: boolean }[]; venue: { name: string; slug: string } | null };

/** Tagged artists and venue on an event page, each linking to a followable profile. */
export function EventLineup({ eventId }: { eventId: string }) {
  const [l, setL] = useState<Lineup | null>(null);
  useEffect(() => {
    api<Lineup>(`/api/v1/events/${eventId}/lineup`).then(setL).catch(() => {});
  }, [eventId]);
  if (!l || (l.artists.length === 0 && !l.venue)) return null;
  return (
    <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
      {l.artists.length > 0 && <span className="text-muted">Line-up:</span>}
      {l.artists.map((a) => (
        <Link key={a.id} href={`/artist/${a.slug}`} className="rounded-full border border-line px-3 py-1 hover:border-gold">
          {a.name}{a.verified ? " ✓" : ""}
        </Link>
      ))}
      {l.venue && (
        <Link href={`/venue/${l.venue.slug}`} className="rounded-full border border-line px-3 py-1 hover:border-gold">
          @ {l.venue.name}
        </Link>
      )}
    </div>
  );
}
