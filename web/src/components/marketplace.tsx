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
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {listings.map((l) => (
        <Link key={l.id} href={`/resale/${l.id}`} className="block min-w-0 overflow-hidden rounded-xl border border-line bg-card hover:border-gold/40">
          <span className="relative block aspect-square overflow-hidden bg-input">
            <Banner src={l.event.bannerImageUrl} title={l.event.title} className="h-full" size="thumb" />
            <span className="absolute bottom-1.5 left-1.5 rounded-full bg-gold px-2 py-0.5 text-xs font-semibold text-ink">{zar(l.askingPrice)}</span>
          </span>
          <div className="p-3">
            <p className="text-xs uppercase tracking-[0.16em] text-gold">{l.ticketType}</p>
            <h2 className="mt-1 line-clamp-2 text-sm font-semibold">{l.event.title}</h2>
            <p className="text-sm text-paper/70">
              {when(l.event.startDateTime)} · {l.event.venueName}, {l.event.city}
            </p>
            <p className="mt-2 text-xs text-paper/70">Face {zar(l.faceValue)} · cap {zar(l.maxAsk)}</p>
          </div>
        </Link>
      ))}
    </div>
  );
}
