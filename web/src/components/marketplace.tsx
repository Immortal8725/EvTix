"use client";

import { InfiniteList } from "@/components/infinite-list";
import Link from "next/link";
import { Ticket } from "lucide-react";
import { Banner } from "@/components/banner";
import { zar, when } from "@/lib/api";
import type { ResaleListing } from "@/lib/server";

/** Resale listings as an Explore-style poster grid in the Azantix identity. */
export function Marketplace({ listings }: { listings: ResaleListing[] }) {
  if (!listings.length) {
    return (
      <div className="border-t border-line px-6 py-12 text-center">
        <span className="mx-auto flex size-16 items-center justify-center rounded-full border-2 border-paper" aria-hidden="true"><Ticket className="size-7" /></span>
        <p className="mt-3 font-semibold text-paper">No listings right now</p>
        <p className="mt-1 text-sm text-muted">Check back after a sold-out night, or list your own.</p>
      </div>
    );
  }
  return (
    <ul className="grid grid-cols-2 gap-0.5 border-t border-line md:grid-cols-3" aria-label="Resale listings">
      <InfiniteList as="li" loop>
        {listings.map((l) => (
        <li key={l.id}>
          <Link href={`/resale/${l.id}`} className="group relative block aspect-[4/5] overflow-hidden bg-input" aria-label={`${l.event.title}, ${l.ticketType}, ${zar(l.askingPrice)}`}>
            <Banner src={l.event.bannerImageUrl} title={l.event.title} className="h-full transition-transform group-hover:scale-[1.02]" size="thumb" />
            <span className="absolute left-1.5 top-1.5 rounded-full bg-black/65 px-2 py-0.5 text-[11px] font-semibold text-white">{l.ticketType}</span>
            <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/50 to-transparent px-2 pb-2 pt-10 text-white">
              <span className="line-clamp-2 text-xs font-semibold leading-tight">{l.event.title}</span>
              <span className="mt-0.5 block text-sm font-semibold">{zar(l.askingPrice)}</span>
              <span className="block truncate text-[11px] text-white/80">{when(l.event.startDateTime)} · {l.event.venueName}, {l.event.city}</span>
              <span className="block text-[11px] text-white/80">Face {zar(l.faceValue)} · cap {zar(l.maxAsk)}</span>
            </span>
          </Link>
        </li>
      ))}
      </InfiniteList>
    </ul>
  );
}
