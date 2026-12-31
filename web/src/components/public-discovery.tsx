"use client";

import { InfiniteSentinel } from "@/components/infinite-sentinel";
import { canLoop, hasInfiniteMore, infiniteItems, nextInfiniteCount } from "@/lib/infinite-items";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { Banner } from "@/components/banner";
import { OsmMap } from "@/components/osm-map";
import { money, when } from "@/lib/api";
import { CATS } from "@/lib/browse";
import { cardPriceText } from "@/lib/listing";
import { distanceLabel, SA_BOUNDS, SA_CENTRE } from "@/lib/nearby";
import { discoverEvents, discoveryPins, exactPosition, locationChoices, nearDiscovery, type DiscoveryEvent, type DiscoveryMode, type Place } from "@/lib/public-discovery";

const MODES: { mode: Exclude<DiscoveryMode, "filters">; href: string; label: string }[] = [
  { mode: "search", href: "/explore", label: "Search events" },
  { mode: "venue", href: "/explore?view=venue", label: "By venue" },
  { mode: "map", href: "/campus/nearby", label: "Map" },
  { mode: "near", href: "/campus/nearby?view=near", label: "Near me" },
];

export function DiscoveryNav({ mode }: { mode: DiscoveryMode }) {
  return (
    <nav aria-label="Ways to find events" className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
      {MODES.map((m) => (
        <Link key={m.mode} href={m.href} aria-current={mode === m.mode ? "page" : undefined}
          className={`inline-flex min-h-11 items-center justify-center rounded-full border px-3 text-sm font-semibold ${mode === m.mode ? "border-gold bg-gold text-ink" : "border-line text-paper hover:border-gold"}`}>
          {m.label}
        </Link>
      ))}
    </nav>
  );
}

export function DiscoveryUnavailable() {
  const router = useRouter();
  return <div className="card space-y-3 p-4">
    <p role="status">Public events could not be loaded.</p>
    <button type="button" className="min-h-11 rounded-full border border-line px-4 text-sm font-semibold" onClick={() => router.refresh()}>Try again</button>
  </div>;
}

const input = "mt-1 block min-h-12 w-full rounded-xl border border-line bg-input px-4 py-2 text-base text-paper";
const action = "inline-flex min-h-11 items-center rounded-full border border-line px-4 text-sm font-semibold text-paper";
const PAGE = 24;

function categoryChoices(events: DiscoveryEvent[]) {
  const choices = new Map(CATS.map((c) => [c.id, c.label]));
  for (const e of events) if (e.category && !choices.has(e.category)) choices.set(e.category, e.category);
  return [...choices];
}

export function PublicDiscovery({ mode, events, query = "", city: initialCity = "" }: {
  mode: Exclude<DiscoveryMode, "filters">; events: DiscoveryEvent[]; query?: string; city?: string;
}) {
  const router = useRouter();
  const [search, setSearch] = useState(query);
  const [city, setCity] = useState(initialCity);
  const [venue, setVenue] = useState("");
  const [category, setCategory] = useState("all");
  const [shown, setShown] = useState(PAGE);
  const [radius, setRadius] = useState(25);
  const [here, setHere] = useState<Place | null>(null);
  const [note, setNote] = useState("");
  const [locating, setLocating] = useState(false);
  const [pinSlugs, setPinSlugs] = useState<string[] | null>(null);
  const resultsHeading = useRef<HTMLHeadingElement>(null);
  const mapMode = mode === "map" || mode === "near";
  const choices = useMemo(() => locationChoices(events, city), [events, city]);
  const categories = useMemo(() => categoryChoices(events), [events]);
  const scoped = useMemo(() => {
    const matchingCategory = category === "all" ? events : events.filter((e) => e.category === category);
    if (mode === "near" && here) return nearDiscovery(matchingCategory, here, radius);
    return discoverEvents(matchingCategory, {
      query: mode === "search" ? search : undefined, city: mode !== "near" ? city : undefined,
      venue: mode === "venue" ? venue : undefined,
    });
  }, [events, category, mode, here, radius, search, city, venue]);
  const pins = useMemo(() => mapMode ? discoveryPins(scoped) : [], [mapMode, scoped]);
  const shownEvents = pinSlugs ? scoped.filter((e) => pinSlugs.includes(e.slug)) : scoped;
  const unpinned = mapMode && !pinSlugs ? scoped.filter((e) => !exactPosition(e)).length : 0;

  function resetResults() { setPinSlugs(null); setShown(PAGE); }
  function locate() {
    const geo = navigator.geolocation;
    resetResults();
    const unavailable = () => {
      setHere(null);
      setLocating(false);
      setNote("Location is off or unavailable. All matching public events are still listed below, or browse by venue.");
    };
    if (!geo) return unavailable();
    setLocating(true);
    setNote("Waiting for location permission…");
    geo.getCurrentPosition(
      ({ coords }) => {
        setHere({ lat: coords.latitude, lng: coords.longitude });
        setNote("Using your location for this visit. Azantix does not save it.");
        setLocating(false);
      }, unavailable, { enableHighAccuracy: false, timeout: 8000, maximumAge: 0 },
    );
  }

  return (
    <div className="space-y-5">
      <div className="card space-y-3 p-4">
        {mode === "search" && (
          <label className="block text-sm font-semibold">
            Search by event, city, town or venue
            <input className={input} name="q" type="search" value={search} maxLength={140} placeholder="e.g. jazz, Centurion, or a venue name"
              onChange={(e) => { setSearch(e.target.value); resetResults(); }} />
          </label>
        )}
        {mode === "near" && (
          <>
            <p>Location is optional. Allow it to find events within the distance you choose.</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={locate} disabled={locating} className="min-h-11 rounded-full bg-action px-4 text-sm font-semibold text-action-fg disabled:opacity-65">
                {locating ? "Finding your location…" : here ? "Update my location" : "Use my location"}
              </button>
              <Link href="/explore?view=venue" className={action}>Browse by venue instead</Link>
            </div>
            {note && <p className="text-sm text-muted" role="status">{note}</p>}
          </>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          {mode !== "near" && (
            <label className="block text-sm font-semibold">
              City or town
              <select className={input} value={city} onChange={(e) => { setCity(e.target.value); setVenue(""); resetResults(); }}>
                <option value="">All cities and towns</option>
                {choices.cities.map((name) => <option key={name} value={name}>{name}</option>)}
              </select>
            </label>
          )}
          {mode === "venue" && (
            <label className="block text-sm font-semibold">
              Venue
              <select className={`${input} disabled:opacity-65`} value={venue} disabled={!city || !choices.venues.length}
                onChange={(e) => { setVenue(e.target.value); resetResults(); }}>
                <option value="">{!city ? "Choose a city or town first" : choices.venues.length ? "All venues" : "No venue names listed"}</option>
                {choices.venues.map((name) => <option key={name} value={name}>{name}</option>)}
              </select>
            </label>
          )}
          <label className="block text-sm font-semibold">
            Category
            <select className={input} value={category} onChange={(e) => { setCategory(e.target.value); resetResults(); }}>
              {categories.map(([id, title]) => <option key={id} value={id}>{id === "all" ? "All categories" : title}</option>)}
            </select>
          </label>
          {mode === "near" && (
            <label className="block text-sm font-semibold">
              Distance from you
              <select className={`${input} disabled:opacity-65`} disabled={!here} value={radius} onChange={(e) => { setRadius(Number(e.target.value)); resetResults(); }}>
                {[5, 10, 25, 50].map((r) => <option key={r} value={r}>{r} km</option>)}
              </select>
            </label>
          )}
        </div>
        {mode === "search" && <Link href="/explore?view=filters" className="inline-flex min-h-11 items-center text-sm font-semibold text-gold underline">More filters</Link>}
      </div>
      {mapMode && (mode === "map" || here) && (
        <section aria-label="Event map" className="space-y-3">
          {pins.length ? (
            <>
              <a href="#event-results" className="inline-flex min-h-11 items-center text-sm font-semibold text-gold underline">Skip to event list</a>
              <OsmMap centerLat={here?.lat ?? SA_CENTRE[0]} centerLng={here?.lng ?? SA_CENTRE[1]}
                bounds={mode === "map" && !city ? SA_BOUNDS : null} radiusKm={mode === "near" && here ? radius : null} pins={pins}
                onGroup={(slugs) => { setPinSlugs(slugs); setShown(PAGE); resultsHeading.current?.focus(); }}
                onOpen={(slug) => router.push(`/events/${encodeURIComponent(slug)}`)} />
            </>
          ) : (
            <p className="card p-4 text-sm text-muted" role="status">
              No events in this view have an exact venue pin. Browse the list below or try another location.
            </p>
          )}
          {unpinned > 0 && <p className="text-sm text-muted" role="status">
            {unpinned === 1 ? "1 event has no exact venue pin and is listed below." : `${unpinned} events have no exact venue pin and are listed below.`}
          </p>}
        </section>
      )}
      <section aria-labelledby="event-results" className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="event-results" className="font-display text-2xl" tabIndex={-1} ref={resultsHeading}>
            {pinSlugs ? "Events at this point" : mode === "near" && here ? "Events near you" : "Events"}
          </h2>
          <span className="text-sm text-muted" role="status">{shownEvents.length} {shownEvents.length === 1 ? "event" : "events"}</span>
        </div>
        {pinSlugs && <button type="button" onClick={resetResults} className="min-h-11 text-sm font-semibold text-gold underline">Show all events in this view</button>}
        {!shownEvents.length && <p className="card p-4 text-muted">
          {mode === "near" && here ? "No events with exact coordinates within this distance. Try a wider radius or browse by venue."
            : search || city || venue || category !== "all" ? "No events match those filters." : "No upcoming public events are listed right now."}
        </p>}
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {infiniteItems(shownEvents, shown, canLoop(shownEvents.length, !search.trim() && !pinSlugs), (e) => e.id).map(({ item: e, key }, i) => {
            const distance = "distanceKm" in e && typeof e.distanceKm === "number" ? distanceLabel(e.distanceKm) : "";
            return (
              <li key={key} data-infinite-loop-start={i === shownEvents.length ? "" : undefined} className="card flex min-w-0 overflow-hidden">
                <Link href={`/events/${encodeURIComponent(e.slug)}`} className="flex min-w-0 flex-1 flex-col">
                  <Banner src={e.bannerImageUrl} title={e.title} className="h-36" />
                  <div className="flex min-w-0 flex-1 flex-col gap-2 p-4">
                    <time dateTime={e.startDateTime} className="text-sm font-semibold text-muted">{when(e.startDateTime)}</time>
                    <h3 className="break-words font-display text-xl">{e.title}</h3>
                    <p className="break-words text-sm text-muted">{[e.venueName, e.city, distance].filter(Boolean).join(" · ")}</p>
                    {mapMode && !exactPosition(e) && <p className="text-sm text-muted">Venue not pinned on the map</p>}
                    <p className="mt-auto border-t border-line pt-3 text-sm font-semibold text-paper">{cardPriceText(e, e.fromPrice, (n) => money(n, e.currency || "ZAR"))}</p>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
        <InfiniteSentinel
          hasMore={hasInfiniteMore(shown, shownEvents.length, !search.trim() && !pinSlugs)}
          batch={JSON.stringify([shown, search, city, venue, category, radius, pinSlugs])}
          itemCount={shownEvents.length}
          onLoadMore={() => setShown((n) => nextInfiniteCount(n, shownEvents.length, PAGE, !search.trim() && !pinSlugs))}
          looping={canLoop(shownEvents.length, !search.trim() && !pinSlugs)}
          remaining={Math.max(0, shownEvents.length - shown)}
          onLoadAll={() => setShown(shownEvents.length)}
          fallbackLabel={shownEvents.length > shown ? 'Show more (' + (shownEvents.length - shown) + ' left)' : 'Show more'}
        />
      </section>
    </div>
  );
}
