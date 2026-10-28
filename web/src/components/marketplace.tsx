"use client";

import Link from "next/link";
import { Banner } from "@/components/banner";
import { zar, when } from "@/lib/api";
import type { ResaleListing } from "@/lib/server";

export function Marketplace({ listings }: { listings: ResaleListing[] }) {
  if (!listings.length) {
    return <p className="text-paper/70">No listings right now. Check back after a sold-out night, or list your own.</p>;
  }
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {listings.map((l) => (
        <Link key={l.id} href={`/resale/${l.id}`} className="card overflow-hidden hover:border-gold/40">
          <Banner src={l.event.bannerImageUrl} title={l.event.title} className="h-28" />
          <div className="p-4">
            <p className="text-xs uppercase tracking-[0.16em] text-gold">{l.ticketType}</p>
            <h2 className="mt-1 font-display text-2xl">{l.event.title}</h2>
            <p className="text-sm text-paper/70">
              {when(l.event.startDateTime)} · {l.event.venueName}, {l.event.city}
            </p>
            <div className="mt-3 flex items-end justify-between">
              <p className="font-display text-3xl text-gold">{zar(l.askingPrice)}</p>
              <p className="text-xs text-paper/70">Face {zar(l.faceValue)} · cap {zar(l.maxAsk)}</p>
            </div>
          </div>
        </Link>
      ))}
    </div>
  );
}
