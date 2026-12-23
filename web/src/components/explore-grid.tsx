"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Search, Users } from "lucide-react";
import { Banner } from "@/components/banner";
import { PeopleSearchPanel } from "@/components/social-ui";
import type { DiscoveryEvent } from "@/lib/public-discovery";

const PAGE = 30;

/** Azantix Explore: switch seamlessly between Events and People search. */
export function ExploreGrid({
  events,
  initialTab = "events",
  initialQuery = "",
}: {
  events: DiscoveryEvent[];
  initialTab?: "events" | "people";
  initialQuery?: string;
}) {
  const [tab, setTab] = useState<"events" | "people">(initialTab);
  const [query, setQuery] = useState(initialQuery);
  const [shown, setShown] = useState(PAGE);
  const q = query.trim().toLowerCase();
  const matches = useMemo(
    () => (q ? events.filter((e) => [e.title, e.venueName, e.city, e.category].some((v) => (v || "").toLowerCase().includes(q))) : events),
    [events, q],
  );

  return (
    <div className="-mx-4 -my-6 w-auto max-w-3xl md:mx-auto">
      <h1 className="sr-only">Explore events and people</h1>

      <div role="tablist" aria-label="Explore" className="mx-4 mb-3 grid grid-cols-3 rounded-xl bg-[var(--surface)] p-1">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "events"}
          onClick={() => setTab("events")}
          className={
            "min-h-9 rounded-lg text-sm font-semibold transition-colors " +
            (tab === "events" ? "bg-gold text-ink" : "text-muted hover:text-paper")
          }
        >
          Events
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "people"}
          onClick={() => setTab("people")}
          className={
            "inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg text-sm font-semibold transition-colors " +
            (tab === "people" ? "bg-gold text-ink" : "text-muted hover:text-paper")
          }
        >
          <Users className="size-3.5" aria-hidden="true" />
          <span>People</span>
        </button>
        <Link
          href="/communities"
          className="inline-flex min-h-9 items-center justify-center rounded-lg text-sm font-semibold text-muted transition-colors hover:text-paper"
        >
          Clubs
        </Link>
      </div>

      {tab === "people" ? (
        <PeopleSearchPanel initialQuery={initialQuery} />
      ) : (
        <>
          <div className="px-4 pb-3">
            <label className="flex min-h-11 items-center gap-2 rounded-xl bg-input px-3 text-muted focus-within:ring-2 focus-within:ring-gold">
              <Search className="size-4 shrink-0" aria-hidden="true" />
              <span className="sr-only">Search events</span>
              <input
                type="search"
                value={query}
                onChange={(e) => { setQuery(e.target.value); setShown(PAGE); }}
                placeholder="Search events"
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
        </>
      )}
    </div>
  );
}
