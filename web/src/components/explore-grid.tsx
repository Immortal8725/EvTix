"use client";

import { InfiniteSentinel } from "@/components/infinite-sentinel";
import { flipOffset, flipPoint, type FlipPoint } from "@/lib/explore-flip";
import { canLoop, hasInfiniteMore, infiniteItems, nextInfiniteCount } from "@/lib/infinite-items";

import Link from "next/link";
import { SectorPills } from "@/components/sector-pills";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { LocateFixed, MapPin, RefreshCw, Search, Sparkles, Users } from "lucide-react";
import { Banner } from "@/components/banner";
import { PeopleSearchPanel } from "@/components/social-ui";
import { ExplorePreview, readGoingIds, readLikedIds } from "@/components/explore-preview";
import { getToken, getUser, SESSION_EVENT } from "@/lib/api";
import { placeLabel, type DiscoveryEvent } from "@/lib/public-discovery";
import { QUICK_FILTERS, applyQuickFilter, type QuickFilter } from "@/lib/explore-quick";
import {
  initialRotation,
  mosaicSlots,
  nextRotationSlot,
  rotateSlot,
  type RotationState,
} from "@/lib/explore-tiles";
import {
  LOCATION_STORAGE_KEY,
  cityPills,
  emptyProfile,
  hasInterest,
  interestStorageKey,
  nearestCity,
  parseLocation,
  parseProfile,
  promotePicks,
  rankExplore,
  recordSignal,
  withKnownFlags,
  type ExploreLocation,
  type InterestProfile,
  type SignalKind,
} from "@/lib/explore-interest";

const PAGE = 30;
const ROTATE_MS = 9000;
const FADE_EVERY_MS = 5000;
const FADE_OUT_MS = 350;
const FADE_IN_MS = 400;
const INTERACT_PAUSE_MS = 2500;

function currentUserId(): string | null {
  try {
    return (getToken() && getUser()?.id) || null;
  } catch {
    return null;
  }
}

function readLocal(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeLocal(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* storage unavailable: ranking still works for this visit */
  }
}

/** Azantix Explore: floating, interest- and location-ranked Events, plus People search and Clubs. */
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

  const [userId, setUserId] = useState<string | null | undefined>(undefined);
  const [profile, setProfile] = useState<InterestProfile>(emptyProfile);
  const [location, setLocation] = useState<ExploreLocation>({ mode: "all" });
  const [locating, setLocating] = useState(false);
  const [locationNote, setLocationNote] = useState("");
  const [seed, setSeed] = useState(0);
  const [paused, setPaused] = useState(false);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [quick, setQuick] = useState<QuickFilter>("all");
  const lastActive = useRef(0);
  const [now, setNow] = useState(0);
  const gridRef = useRef<HTMLUListElement>(null);
  const cityRowRef = useRef<HTMLDivElement>(null);
  const positions = useRef(new Map<string, FlipPoint>());

  // Account (or guest) and saved interest / location, read on this device only.
  useEffect(() => {
    const refresh = () => setUserId(currentUserId());
    refresh();
    setNow(Date.now());
    window.addEventListener(SESSION_EVENT, refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener(SESSION_EVENT, refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);

  useEffect(() => {
    if (userId === undefined) return;
    const stored = parseProfile(readLocal(interestStorageKey(userId)));
    const ids = events.map((e) => e.id);
    setProfile(withKnownFlags(stored, readLikedIds(userId, ids), readGoingIds(ids)));
  }, [userId, events]);

  const applyLocation = useCallback((next: ExploreLocation) => {
    setLocation(next);
    writeLocal(LOCATION_STORAGE_KEY, JSON.stringify(next));
  }, []);

  const detect = useCallback(
    (silent: boolean) => {
      if (typeof navigator === "undefined" || !navigator.geolocation) {
        if (!silent) setLocationNote("Location is not available in this browser. Pick a city instead.");
        return;
      }
      if (!silent) setLocating(true);
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const point = { lat: pos.coords.latitude, lng: pos.coords.longitude };
          const city = nearestCity(point, events);
          applyLocation({ mode: "near", ...point, city });
          setLocating(false);
          setLocationNote("Showing events near you in " + city + " first.");
        },
        () => {
          setLocating(false);
          if (!silent) setLocationNote("We couldn't get your location. Pick a city instead.");
        },
        { enableHighAccuracy: false, timeout: 10000, maximumAge: 5 * 60 * 1000 },
      );
    },
    [applyLocation, events],
  );

  useEffect(() => {
    const saved = parseLocation(readLocal(LOCATION_STORAGE_KEY));
    setLocation(saved);
    // If location was already allowed, refresh "Near me" quietly without prompting.
    if (saved.mode === "near" && typeof navigator !== "undefined" && navigator.permissions?.query) {
      navigator.permissions
        .query({ name: "geolocation" as PermissionName })
        .then((p) => {
          if (p.state === "granted") detect(true);
        })
        .catch(() => {});
    }
  }, [detect]);

  const record = useCallback(
    (event: DiscoveryEvent, kind: SignalKind) => {
      setProfile((p) => {
        const next = recordSignal(p, event, kind);
        if (userId !== undefined) writeLocal(interestStorageKey(userId), JSON.stringify(next));
        return next;
      });
    },
    [userId],
  );

  const matches = useMemo(() => {
    const searched = q ? events.filter((e) => [e.title, e.venueName, e.city, e.category].some((v) => (v || "").toLowerCase().includes(q))) : events;
    // Quick strip (Tonight / This weekend / Free / Under R100) filters straight away on the default Explore screen.
    return applyQuickFilter(searched, quick, now > 0 ? new Date(now) : new Date());
  }, [events, q, quick, now]);

  // Server and first client paint keep the catalogue order (stable hydration); ranking starts once the device is read.
  const ready = userId !== undefined && now > 0;
  const ranked = useMemo(() => {
    if (!ready) return matches.map((event) => ({ event, pill: null as string | null, recommended: false }));
    const r = rankExplore(matches, profile, location, now, q ? 0 : seed);
    const order = q ? r : promotePicks(r, seed);
    return order.map((x) => ({ event: x.event, pill: x.pill, recommended: x.recommended }));
  }, [matches, profile, location, seed, ready, q, now]);

  const pills = useMemo(() => cityPills(events), [events]);
  const pillById = useMemo(() => new Map(ranked.map((r) => [r.event.id, r.pill])), [ranked]);

  // Keep freshness current. Tile changes themselves use the fade rotation below,
  // so the mosaic does not reshuffle underneath a visitor.
  useEffect(() => {
    if (tab !== "events" || q) return;
    const mark = () => {
      lastActive.current = Date.now();
    };
    const names = ["pointerdown", "wheel", "touchmove", "keydown", "scroll"];
    names.forEach((n) => window.addEventListener(n, mark, { passive: true }));
    const timer = window.setInterval(() => {
      setNow(Date.now());
    }, ROTATE_MS);
    return () => {
      names.forEach((n) => window.removeEventListener(n, mark));
      window.clearInterval(timer);
    };
  }, [tab, q, previewId]);

  useEffect(() => {
    setPaused(!!previewId);
  }, [previewId]);

  // Keep the chosen city pill visible in the scrolling location bar.
  useEffect(() => {
    const row = cityRowRef.current;
    const active = row?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!row || !active) return;
    const left = active.getBoundingClientRect().left - row.getBoundingClientRect().left + row.scrollLeft;
    if (left + active.offsetWidth > row.scrollLeft + row.clientWidth || left < row.scrollLeft) {
      row.scrollTo({ left: Math.max(0, left - 8), behavior: "smooth" });
    }
  }, [location, tab, ready]);

  // FLIP: when the order changes, cards glide from their old spot to the new one, so they float up naturally.
  useLayoutEffect(() => {
    const grid = gridRef.current;
    if (!grid) return;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const next = new Map<string, FlipPoint>();
    const scrollX = window.scrollX || 0;
    const scrollY = window.scrollY || 0;
    for (const li of Array.from(grid.children) as HTMLElement[]) {
      const id = li.dataset.loopKey || li.dataset.id;
      if (!id) continue;
      // Document coordinates: scrolling alone must not count as a move.
      const point = flipPoint(li.getBoundingClientRect(), scrollX, scrollY);
      next.set(id, point);
      if (reduce) continue;
      const offset = flipOffset(positions.current.get(id), point);
      if (!offset) continue;
      const { dx, dy } = offset;
      li.animate(
        [
          { transform: "translate(" + dx + "px, " + dy + "px)", opacity: 0.85 },
          { transform: "translate(0, 0)", opacity: 1 },
        ],
        { duration: 900, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
      );
    }
    positions.current = next;
  }, [ranked, shown, tab]);

  const rankedIds = useMemo(() => ranked.map((r) => r.event.id), [ranked]);
  const loop = canLoop(rankedIds.length, !q);
  const firstPass = Math.min(shown, rankedIds.length);
  const rankedKey = rankedIds.join("|") + "#" + firstPass;
  const byId = useMemo(() => new Map(ranked.map((r) => [r.event.id, r])), [ranked]);
  const [rotation, setRotation] = useState<RotationState>(() => initialRotation([], 0));
  const [fade, setFade] = useState<{ slot: number; phase: "out" | "in" } | null>(null);
  const rotationRef = useRef(rotation);
  const fadeRef = useRef(fade);
  const cursorRef = useRef(0);
  const heldSlots = useRef(new Set<number>());
  const interactUntil = useRef(0);
  const reducedMotion = useRef(false);
  const previewOpen = useRef(false);
  useEffect(() => {
    rotationRef.current = rotation;
  }, [rotation]);
  useEffect(() => {
    fadeRef.current = fade;
  }, [fade]);
  useEffect(() => {
    previewOpen.current = !!previewId;
  }, [previewId]);

  useEffect(() => {
    setRotation(initialRotation(rankedIds, firstPass));
    setFade(null);
    cursorRef.current = 0;
    // Reset the visible window when the ranked list or page size changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rankedKey]);

  useEffect(() => {
    const mq = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    if (!mq) return;
    const sync = () => {
      reducedMotion.current = mq.matches;
    };
    sync();
    mq.addEventListener?.("change", sync);
    return () => mq.removeEventListener?.("change", sync);
  }, []);

  // Disappear and appear: fade one tile out, swap in an off-screen event, fade it back in.
  useEffect(() => {
    if (tab !== "events") return;
    let cancelled = false;
    let outTimer = 0;
    let inTimer = 0;

    const busy = () =>
      document.hidden ||
      previewOpen.current ||
      reducedMotion.current ||
      Date.now() < interactUntil.current ||
      Date.now() - lastActive.current < 1200 ||
      heldSlots.current.size > 0;

    const tick = () => {
      if (cancelled || fadeRef.current || busy()) return;
      const state = rotationRef.current;
      if (state.pool.length === 0 || state.slots.length === 0) return;
      const slot = nextRotationSlot(state.slots.length, cursorRef.current, heldSlots.current);
      if (slot == null) return;
      cursorRef.current = slot + 1;
      setFade({ slot, phase: "out" });
      outTimer = window.setTimeout(() => {
        if (cancelled) return;
        // If the visitor grabbed this tile while it was fading out, put it back.
        if (heldSlots.current.has(slot) || previewOpen.current) {
          setFade(null);
          return;
        }
        const swapped = rotateSlot(rotationRef.current, slot);
        if (!swapped) {
          setFade(null);
          return;
        }
        rotationRef.current = swapped;
        setRotation(swapped);
        setFade({ slot, phase: "in" });
        inTimer = window.setTimeout(() => {
          if (!cancelled) setFade(null);
        }, FADE_IN_MS);
      }, FADE_OUT_MS);
    };

    const timer = window.setInterval(tick, FADE_EVERY_MS);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.clearTimeout(outTimer);
      window.clearTimeout(inTimer);
    };
  }, [tab, rankedKey]);

  const markInteract = () => {
    // Event handler, not render: the timestamp records when the visitor last interacted.
    // eslint-disable-next-line react-hooks/purity
    const t = Date.now();
    interactUntil.current = t + INTERACT_PAUSE_MS;
    lastActive.current = t;
  };

  const previewIndex = previewId ? ranked.findIndex((r) => r.event.id === previewId) : -1;
  const previewItems = useMemo(() => ranked.map((r) => r.event), [ranked]);

  function openPreview(event: DiscoveryEvent) {
    record(event, "open");
    setPreviewId(event.id);
  }

  const personalised = ready && (hasInterest(profile) || location.mode !== "all");
  const chip = (active: boolean) =>
    "inline-flex min-h-9 shrink-0 items-center gap-1 rounded-full border px-3 text-xs font-semibold transition-colors " +
    (active ? "border-gold bg-gold text-ink" : "border-line bg-[var(--surface)] text-paper hover:border-gold");

  return (
    <div className="-mx-4 -my-6 w-auto max-w-3xl md:mx-auto">
      <h1 className="sr-only">Explore events and people</h1>

      {tab === "events" && (
        <div
          role="group"
          aria-label="Quick filters"
          data-testid="explore-quick-strip"
          className="mx-3 mb-3 flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {QUICK_FILTERS.map((f) => {
            const active = quick === f.id;
            return (
              <button
                key={f.id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setQuick(f.id);
                  setShown(PAGE);
                }}
                className={
                  "inline-flex min-h-9 shrink-0 items-center whitespace-nowrap rounded-full border px-2.5 text-xs font-semibold transition-colors " +
                  (active ? "border-gold bg-gold text-ink" : "border-line bg-[var(--card-bg)] text-paper hover:border-gold")
                }
              >
                {f.label}
              </button>
            );
          })}
        </div>
      )}

      <div role="tablist" aria-label="Explore" className="mx-4 mb-3 grid grid-cols-5 rounded-xl bg-[var(--surface)] p-1">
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
          href="/market"
          className="inline-flex min-h-9 items-center justify-center rounded-lg text-sm font-semibold text-muted transition-colors hover:text-paper"
        >
          Market
        </Link>
        <Link
          href="/shops"
          className="inline-flex min-h-9 items-center justify-center rounded-lg text-sm font-semibold text-muted transition-colors hover:text-paper"
        >
          Shops
        </Link>
        <Link
          href="/posts"
          className="inline-flex min-h-9 items-center justify-center rounded-lg text-sm font-semibold text-muted transition-colors hover:text-paper"
        >
          Posts
        </Link>
        <Link
          href="/communities"
          className="inline-flex min-h-9 items-center justify-center rounded-lg text-sm font-semibold text-muted transition-colors hover:text-paper"
        >
          Clubs
        </Link>
      </div>

      {tab === "events" && (
        <nav aria-label="Browse by sector" className="mx-4 mb-3" data-testid="explore-sectors">
          <SectorPills
            sector=""
            subCategory=""
            hrefFor={(sec, sub) =>
              sec ? "/market?sector=" + sec + (sub ? "&subCategory=" + sub : "") : "/market"
            }
          />
        </nav>
      )}

      {tab === "people" ? (
        <PeopleSearchPanel initialQuery={initialQuery} />
      ) : (
        <>
          <div className="px-4 pb-3">
            <label className="focus-shell flex min-h-11 items-center gap-2 rounded-xl bg-input px-3 text-muted focus-within:ring-2 focus-within:ring-gold">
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

            <div className="mt-2 flex flex-wrap items-center gap-1.5" data-testid="explore-location-bar">
              <button
                type="button"
                onClick={() => detect(false)}
                aria-pressed={location.mode === "near"}
                className={chip(location.mode === "near")}
              >
                <LocateFixed className={"size-3.5 " + (locating ? "animate-pulse" : "")} aria-hidden="true" />
                {locating ? "Locating…" : location.mode === "near" ? "Near me · " + location.city : "Near me"}
              </button>
              <div ref={cityRowRef} className="contents" role="group" aria-label="Choose a city">
                <button type="button" onClick={() => applyLocation({ mode: "all" })} aria-pressed={location.mode === "all"} className={chip(location.mode === "all")}>
                  All SA
                </button>
                {pills.map((city) => {
                  const active = location.mode === "city" && placeLabel(location.city).toLowerCase() === city.toLowerCase();
                  return (
                    <button key={city} type="button" onClick={() => applyLocation({ mode: "city", city })} aria-pressed={active} className={chip(active)}>
                      <MapPin className="size-3" aria-hidden="true" />
                      {city}
                    </button>
                  );
                })}
              </div>
            </div>
            {locationNote && <p className="mt-1 text-xs text-muted" role="status">{locationNote}</p>}

            <div className="mt-2 flex items-center gap-4 text-xs font-semibold text-muted">
              <Link href="/explore?view=filters" className="inline-flex min-h-8 items-center hover:text-gold">Filters</Link>
              <Link href="/explore?view=venue" className="inline-flex min-h-8 items-center hover:text-gold">By venue</Link>
              <Link href="/campus/nearby" className="inline-flex min-h-8 items-center hover:text-gold">Map</Link>
              <button
                type="button"
                onClick={() => setSeed((s) => s + 1)}
                className="ml-auto inline-flex min-h-8 items-center gap-1.5 hover:text-gold"
                aria-label="Refresh picks"
              >
                <span className={"explore-live-dot " + (paused ? "is-paused" : "")} aria-hidden="true" />
                <Sparkles className="size-3.5 text-gold" aria-hidden="true" />
                <span>{personalised ? "Picked for you" : "Live picks"}</span>
                <RefreshCw className="size-3" aria-hidden="true" />
              </button>
            </div>
          </div>
          <p className="sr-only" role="status">{matches.length} {matches.length === 1 ? "event" : "events"}</p>
          {matches.length === 0 ? (
            <p className="px-4 py-10 text-center text-muted">{q ? "No events match your search." : quick !== "all" ? "No events match this quick filter right now. Try All." : "No upcoming public events are listed right now."}</p>
          ) : (
            <ul
              ref={gridRef}
              className="explore-float-grid grid grid-flow-dense grid-cols-3 gap-1 px-1 pb-2"
              aria-label="Events"
              onScroll={markInteract}
            >
              {(() => {
                const baseSlots = rotation.slots.length ? rotation.slots : rankedIds.slice(0, shown);
                const entries = loop && shown > baseSlots.length && baseSlots.length === rankedIds.length
                  ? infiniteItems(baseSlots, shown, true, (id) => id)
                  : infiniteItems(baseSlots, baseSlots.length, false, (id) => id);
                const layout = mosaicSlots(entries.length);
                return entries.map(({ item: id, key: entryKey }, i) => {
                  const r = byId.get(id);
                  if (!r) return null;
                  const e = r.event;
                  const slot = layout[i];
                  const big = !!slot?.big;
                  const fadingOut = fade?.slot === i && fade.phase === "out";
                  const fadingIn = fade?.slot === i && fade.phase === "in";
                  return (
                    <li
                      key={entryKey}
                      data-id={e.id}
                      data-loop-key={entryKey}
                      data-infinite-loop-start={loop && i === rankedIds.length ? "" : undefined}
                      data-slot={i}
                      className={
                        "explore-float-cell " +
                        (big ? "col-span-2 row-span-2 " : "") +
                        (fadingOut ? "is-fading-out" : "") +
                        (fadingIn ? " is-fading-in" : "")
                      }
                      style={
                        slot
                          ? {
                              gridColumn: slot.colStart + " / span " + slot.colSpan,
                              gridRow: slot.rowStart + " / span " + slot.rowSpan,
                            }
                          : undefined
                      }
                      onPointerEnter={() => {
                        heldSlots.current.add(i);
                        markInteract();
                      }}
                      onPointerLeave={() => {
                        heldSlots.current.delete(i);
                      }}
                      onPointerDown={() => {
                        heldSlots.current.add(i);
                        markInteract();
                      }}
                      onPointerUp={() => {
                        markInteract();
                      }}
                      onFocus={() => {
                        heldSlots.current.add(i);
                        markInteract();
                      }}
                      onBlur={() => {
                        heldSlots.current.delete(i);
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => openPreview(e)}
                        className="explore-float-tile group relative block aspect-square w-full overflow-hidden rounded-md bg-input text-left"
                        style={{ animationDelay: "-" + ((i * 0.73) % 6).toFixed(2) + "s", animationDuration: (5.5 + ((i * 1.37) % 3)).toFixed(2) + "s" }}
                        aria-label={"Preview " + e.title}
                        aria-haspopup="dialog"
                      >
                        <Banner src={e.bannerImageUrl} title={e.title} className="h-full w-full" size={big ? "hero" : "thumb"} fit="cover" />
                        {r.pill && (
                          <span className="absolute left-1 top-1 max-w-[calc(100%-0.5rem)] truncate rounded-full bg-black/60 px-1.5 py-0.5 text-[10px] font-semibold text-[var(--gold-2)] backdrop-blur">
                            {r.pill}
                          </span>
                        )}
                        <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent px-1.5 pb-1 pt-5 text-[11px] font-semibold leading-tight text-white">
                          <span className="line-clamp-2">{e.title}</span>
                        </span>
                      </button>
                    </li>
                  );
                });
              })()}
            </ul>
          )}
          <InfiniteSentinel
            hasMore={hasInfiniteMore(shown, matches.length, loop)}
            batch={JSON.stringify([shown, q, quick])}
            itemCount={matches.length}
            disabled={!ready || previewIndex >= 0 || rotation.slots.length !== Math.min(shown, rankedIds.length)}
            onLoadMore={() => setShown((n) => nextInfiniteCount(n, matches.length, PAGE, loop))}
            looping={loop}
            remaining={Math.max(0, matches.length - shown)}
            onLoadAll={() => setShown(matches.length)}
            fallbackLabel={matches.length > shown ? 'Show more (' + (matches.length - shown) + ' left)' : 'Show more'}
          />
        </>
      )}

      {previewIndex >= 0 && (
        <ExplorePreview
          items={previewItems}
          index={previewIndex}
          userId={userId}
          pillFor={(id) => pillById.get(id) ?? null}
          onIndex={(n) => setPreviewId(previewItems[n]?.id ?? null)}
          onClose={() => setPreviewId(null)}
          onSignal={record}
        />
      )}
    </div>
  );
}
