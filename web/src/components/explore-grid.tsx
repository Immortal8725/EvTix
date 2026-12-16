"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { Banner } from "@/components/banner";
import type { DiscoveryEvent } from "@/lib/public-discovery";

const PAGE = 30;

/** Instagram-style explore: a search field over a tight grid of real event posters. */
export function ExploreGrid({ events }: { events: DiscoveryEvent[] }) {
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState(PAGE);
  const q = query.trim().toLowerCase();
  const matches = useMemo(
    () => (q ? events.filter((e) => [e.title, e.venueName, e.city, e.category].some((v) => (v || "").toLowerCase().includes(q))) : events),
    [events, q],
  );

  return (
    <div className="-mx-4 -my-6 w-auto max-w-3xl md:mx-auto">
      <h1 className="sr-only">Explore events</h1>
      <div className="px-4 pb-3">
        <label className="flex min-h-11 items-center gap-2 rounded-xl bg-input px-3 text-muted focus-within:ring-2 focus-within:ring-gold">
          <Search className="size-4 shrink-0" aria-hidden="true" />
          <span className="sr-only">Search events</span>
          <input
            type="search"
            value={query}
            onChange={(e) => { setQuery(e.target.value); setShown(PAGE); }}
            placeholder="Search"
            maxLength={140}
            className="min-h-11 w-full bg-transparent text-base text-paper placeholder:text-muted focus:outline-none"
          />
        </label>
        <div className="mt-2 flex gap-4 text-xs font-semibold text-muted">
          <Link href="/explore?view=filters" className="inline-flex min-h-8 items-center hover:text-gold">Filters</Link>
          <Link href="/explore?view=venue" className="inline-flex min-h-8 items-center hover:text-gold">By venue</Link>
          <Link href="/campus/nearby" className="inline-flex min-h-8 items-center hover:text-gold">Map</Link>
        </div>
      </div>
      <p className="sr-only" role="status">{matches.length} {matches.length === 1 ? "event" : "events"}</p>
      {matches.length === 0 ? (
        <p className="px-4 py-10 text-center text-muted">{q ? "No events match your search." : "No upcoming public events are listed right now."}</p>
      ) : (
        <ul className="grid grid-cols-3 gap-0.5" aria-label="Events">
          {matches.slice(0, shown).map((e, i) => {
            // Every ninth tile is larger, like the Instagram explore layout.
            const big = i % 9 === 2;
            return (
              <li key={e.id} className={big ? "col-span-2 row-span-2" : ""}>
                <Link href={"/events/" + encodeURIComponent(e.slug)} className="group relative block aspect-square overflow-hidden bg-input" aria-label={e.title}>
                  <Banner src={e.bannerImageUrl} title={e.title} className="h-full w-full" size={big ? "hero" : "thumb"} fit="cover" />
                  <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent px-1.5 pb-1 pt-5 text-[11px] font-semibold leading-tight text-white">
                    <span className="line-clamp-2">{e.title}</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      {matches.length > shown && (
        <div className="px-4 py-5 text-center">
          <button type="button" onClick={() => setShown((n) => n + PAGE)} className="inline-flex min-h-11 items-center rounded-full border border-line px-5 text-sm font-semibold text-paper hover:border-gold">
            Show more ({matches.length - shown} left)
          </button>
        </div>
      )}
    </div>
  );
}
