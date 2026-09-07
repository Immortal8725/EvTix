"use client";

import Link from "next/link";
import { zar, when } from "@/lib/api";
import type { ResaleListing } from "@/lib/server";

export function Marketplace({ listings }: { listings: ResaleListing[] }) {
  if (!listings.length) {
    return <p className="text-paper/60">No listings right now. Check back after a sold-out night, or list your own.</p>;
  }
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {listings.map((l) => (
        <Link key={l.id} href={`/resale/${l.id}`} className="card overflow-hidden hover:border-gold/40">
          {l.event.bannerImageUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={l.event.bannerImageUrl} alt="" className="h-28 w-full object-cover" />
          )}
          <div className="p-4">
            <p className="text-xs uppercase tracking-[0.16em] text-gold">{l.ticketType}</p>
            <h2 className="mt-1 font-display text-2xl">{l.event.title}</h2>
            <p className="text-sm text-paper/60">
              {when(l.event.startDateTime)} · {l.event.venueName}, {l.event.city}
            </p>
            <div className="mt-3 flex items-end justify-between">
              <p className="font-display text-3xl text-gold">{zar(l.askingPrice)}</p>
              <p className="text-xs text-paper/45">Face {zar(l.faceValue)} · cap {zar(l.maxAsk)}</p>
            </div>
          </div>
        </Link>
      ))}
    </div>
  );
}
