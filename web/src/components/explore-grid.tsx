"use client";

import { InfiniteSentinel } from "@/components/infinite-sentinel";
import { flipOffset, flipPoint, type FlipPoint } from "@/lib/explore-flip";
import { canLoop, hasInfiniteMore, infiniteItems, nextInfiniteCount } from "@/lib/infinite-items";

import Link from "next/link";
import { SectorPills } from "@/components/sector-pills";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { LocateFixed, MapPin, RefreshCw, Search, Sparkles, Users } from "lucide-react";
import { Banner } from "@/components/banner";
import { WelcomePlaceBanner, rememberLocationDenied, rememberLocationGranted, useGrantedGpsOnLoad, useWelcomePlace } from "@/components/welcome-place";
import { gpsLocation } from "@/lib/welcome-place";
import { PeopleSearchPanel } from "@/components/social-ui";
import { ExplorePreview, readGoingIds, readLikedIds } from "@/components/explore-preview";
import { getToken, getUser, SESSION_EVENT } from "@/lib/api";
import { placeLabel, toDiscoveryEvent, type DiscoveryEvent } from "@/lib/public-discovery";
import { QUICK_FILTERS, applyQuickFilter, type QuickFilter } from "@/lib/explore-quick";
import type { IpLocation } from "@/lib/geo-ip";
import {
  initialRotation,
  mosaicSlots,
  nextRotationSlot,
  rotateSlot,
  type RotationState,
} from "@/lib/explore-tiles";
import {
  DEFAULT_RADIUS_KM,
  displayPlace,
  LOCATION_PRIVACY_NOTE,
  LOCATION_STORAGE_KEY,
  MIN_LOCAL_EVENTS,
  RADIUS_OPTIONS,
  cityPills,
  effectiveRadius,
  emptyProfile,
  eventsGeoQuery,
  hasInterest,
  interestStorageKey,
  parseProfile,
  parseStoredLocation,
  partitionByLocation,
  promotePicks,
  rankExplore,
  recordSignal,
  roundCoord,
  withKnownFlags,
  type ExploreLocation,
  type InterestProfile,
  type RadiusPreset,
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

function defaultLocationFromIp(ip: IpLocation | null | undefined): ExploreLocation {
  if (ip?.city) return { mode: "city", city: ip.city, radiusKm: DEFAULT_RADIUS_KM };
  return { mode: "all" };
}

/** Azantix Explore: geofenced, interest- and location-ranked Events, plus People search and Clubs. */
export function ExploreGrid({
  events,
  initialNearbyEvents = [],
  initialIpLocation = null,
  initialTab = "events",
  initialQuery = "",
}: {
  events: DiscoveryEvent[];
  initialNearbyEvents?: DiscoveryEvent[];
  initialIpLocation?: IpLocation | null;
  initialTab?: "events" | "people";
  initialQuery?: string;
}) {
  const [tab, setTab] = useState<"events" | "people">(initialTab);
  const [query, setQuery] = useState(initialQuery);
  const [shown, setShown] = useState(PAGE);
  const q = query.trim().toLowerCase();

  const initialLoc = useMemo(() => defaultLocationFromIp(initialIpLocation), [initialIpLocation]);
  const [userId, setUserId] = useState<string | null | undefined>(undefined);
  const [profile, setProfile] = useState<InterestProfile>(emptyProfile);
  const [location, setLocation] = useState<ExploreLocation>(initialLoc);
  const [localEvents, setLocalEvents] = useState<DiscoveryEvent[]>(events);
  const [nearbyEvents, setNearbyEvents] = useState<DiscoveryEvent[]>(initialNearbyEvents);
  const [loadingGeo, setLoadingGeo] = useState(false);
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
  const loadedGeoKey = useRef(eventsGeoQuery(initialLoc, { includeNearby: true }));
  const allKnownEvents = useRef<DiscoveryEvent[]>([...events, ...initialNearbyEvents]);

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
    const ids = [...localEvents, ...nearbyEvents].map((e) => e.id);
    setProfile(withKnownFlags(stored, readLikedIds(userId, ids), readGoingIds(ids)));
  }, [userId, localEvents, nearbyEvents]);

  const locationRevision = useRef(0);
  const currentLocation = useRef(location);
  useEffect(() => {
    currentLocation.current = location;
  }, [location]);
  const applyLocation = useCallback((next: ExploreLocation, persist = true) => {
    locationRevision.current++;
    setLocation(next);
    setShown(PAGE);
    if (persist) writeLocal(LOCATION_STORAGE_KEY, JSON.stringify(next));
  }, []);

  const detect = useCallback(
    (silent: boolean) => {
      const fallbackCity = initialIpLocation?.city;
      if (typeof navigator === "undefined" || !navigator.geolocation) {
        if (!silent) rememberLocationDenied();
        if (!silent) {
          if (fallbackCity) {
            applyLocation({ mode: "city", city: fallbackCity, radiusKm: DEFAULT_RADIUS_KM }, false);
            setLocationNote("Location is unavailable here. Showing " + fallbackCity + " — or pick a city above.");
          } else {
            setLocationNote("Location is not available in this browser. Pick a city above.");
          }
        }
        return;
      }
      if (!silent) setLocating(true);
      const revision = locationRevision.current;
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          rememberLocationGranted();
          if (silent && revision !== locationRevision.current) return;
          const point = { lat: roundCoord(pos.coords.latitude), lng: roundCoord(pos.coords.longitude) };
          const active = silent ? currentLocation.current : location;
          const radiusKm = effectiveRadius(active) ?? DEFAULT_RADIUS_KM;
          const next = gpsLocation(point, radiusKm, parseStoredLocation(readLocal(LOCATION_STORAGE_KEY)) ?? active, allKnownEvents.current);
          applyLocation(next);
          setLocating(false);
          if (!silent) setLocationNote("Showing events within " + radiusKm + " km of your location.");
        },
        (error) => {
          if (error.code === 1) rememberLocationDenied();
          setLocating(false);
          if (silent) return;
          if (!silent) {
            if (fallbackCity && location.mode === "all") {
              applyLocation({ mode: "city", city: fallbackCity, radiusKm: DEFAULT_RADIUS_KM }, false);
              setLocationNote("Location permission is off. Showing " + fallbackCity + " — or pick any city above.");
            } else if (location.mode !== "all") {
              setLocationNote("Location permission is off. Showing " + displayPlace(location) + " — or pick another city above.");
            } else {
              setLocationNote("Location permission is off. Pick a city above to filter nearby events.");
            }
          }
        },
        { enableHighAccuracy: false, timeout: 10000, maximumAge: 5 * 60 * 1000 },
      );
    },
    [applyLocation, initialIpLocation, location],
  );

  // Explicit user choice in localStorage always beats the IP guess.
  useEffect(() => {
    const saved = parseStoredLocation(readLocal(LOCATION_STORAGE_KEY));
    if (saved) setLocation(saved);
  }, []);

  // Never auto-prompt for geolocation; only use GPS on load if already granted.
  useGrantedGpsOnLoad(() => detect(true));
  const welcomeState = useWelcomePlace(location, setLocation);

  // Server-side filtering: fetch /api/v1/events whenever location or radius changes.
  const geoKey = useMemo(() => eventsGeoQuery(location, { includeNearby: true }), [location]);
  useEffect(() => {
    if (geoKey === loadedGeoKey.current) return;
    const controller = new AbortController();
    setLoadingGeo(true);
    const url = geoKey ? "/api/v1/events?" + geoKey : "/api/v1/events";
    fetch(url, { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error("API " + res.status))))
      .then((data: { events?: Parameters<typeof toDiscoveryEvent>[0][]; nearbyEvents?: Parameters<typeof toDiscoveryEvent>[0][] }) => {
        const nextLocal = (data.events || []).map(toDiscoveryEvent);
        const hasServerNearby = Array.isArray(data.nearbyEvents);
        let nextNearby = hasServerNearby ? (data.nearbyEvents || []).map(toDiscoveryEvent) : [];
        if (location.mode === "all") {
          allKnownEvents.current = nextLocal;
        } else if (!hasServerNearby && nextLocal.length < MIN_LOCAL_EVENTS && allKnownEvents.current.length > 0) {
          // Graceful fallback if the API has not been redeployed with includeNearby yet.
          const part = partitionByLocation(allKnownEvents.current, location, MIN_LOCAL_EVENTS);
          const localIds = new Set(nextLocal.map((e) => e.id));
          nextNearby = part.nearby.filter((e) => !localIds.has(e.id));
        }
        loadedGeoKey.current = geoKey;
        setLocalEvents(nextLocal);
        setNearbyEvents(nextNearby);
        setLoadingGeo(false);
      })
      .catch((err) => {
        if (err?.name === "AbortError") return;
        // Network error fallback: partition whatever we already have locally.
        const part = partitionByLocation(allKnownEvents.current, location, MIN_LOCAL_EVENTS);
        setLocalEvents(part.local);
        setNearbyEvents(part.nearby);
        setLoadingGeo(false);
      });
    return () => controller.abort();
  }, [geoKey, location]);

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
    const searched = q
      ? localEvents.filter((e) => [e.title, e.venueName, e.city, e.category].some((v) => (v || "").toLowerCase().includes(q)))
      : localEvents;
    // Quick strip (Tonight / This weekend / Free / Under R100) filters straight away on the default Explore screen.
    return applyQuickFilter(searched, quick, now > 0 ? new Date(now) : new Date());
  }, [localEvents, q, quick, now]);

  const nearbyMatches = useMemo(() => {
    if (location.mode === "all" || matches.length >= MIN_LOCAL_EVENTS) return [];
    const searched = q
      ? nearbyEvents.filter((e) => [e.title, e.venueName, e.city, e.category].some((v) => (v || "").toLowerCase().includes(q)))
      : nearbyEvents;
    return applyQuickFilter(searched, quick, now > 0 ? new Date(now) : new Date());
  }, [nearbyEvents, location.mode, matches.length, q, quick, now]);

  // Server and first client paint keep the catalogue order (stable hydration); ranking starts once the device is read.
  const ready = userId !== undefined && now > 0;
  const ranked = useMemo(() => {
    if (!ready) return matches.map((event) => ({ event, pill: null as string | null, recommended: false }));
    const r = rankExplore(matches, profile, location, now, q ? 0 : seed);
    const order = q ? r : promotePicks(r, seed);
    return order.map((x) => ({ event: x.event, pill: x.pill, recommended: x.recommended }));
  }, [matches, profile, location, seed, ready, q, now]);

  const nearbyRanked = useMemo(() => {
    return nearbyMatches.map((event) => {
      const dist = event.distanceKm != null && Number.isFinite(event.distanceKm) ? Math.round(event.distanceKm) + " km" : null;
      const city = placeLabel(event.city);
      const pill = dist && city ? dist + " · " + city : city || dist;
      return { event, pill, recommended: false };
    });
  }, [nearbyMatches]);

  const showNearbyDivider = location.mode !== "all" && ranked.length < MIN_LOCAL_EVENTS && nearbyRanked.length > 0;
  const activeCityLabel = location.mode === "all" ? "South Africa" : displayPlace(location);
  const activeRadius = effectiveRadius(location);

  const pills = useMemo(() => cityPills([...localEvents, ...nearbyEvents]), [localEvents, nearbyEvents]);
  const pillById = useMemo(() => {
    const m = new Map<string, string | null>();
    for (const r of ranked) m.set(r.event.id, r.pill);
    for (const r of nearbyRanked) if (!m.has(r.event.id)) m.set(r.event.id, r.pill);
    return m;
  }, [ranked, nearbyRanked]);

  const selectRadius = (val: RadiusPreset | "all") => {
    setLocationNote("");
    if (val === "all") {
      applyLocation({ mode: "all" });
      return;
    }
    if (location.mode === "near") {
      applyLocation({ ...location, radiusKm: val });
      return;
    }
    if (location.mode === "city") {
      applyLocation({ mode: "city", city: location.city, radiusKm: val });
      return;
    }
    const city = initialIpLocation?.city || "Johannesburg";
    applyLocation({ mode: "city", city, radiusKm: val });
  };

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
  // Loop only local results when >= 6 local events exist; when showing the nearby-cities fallback, don't loop the local block above the divider.
  const loop = !showNearbyDivider && canLoop(rankedIds.length, !q);
  const nearbyLoop = showNearbyDivider && canLoop(nearbyRanked.length, !q);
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

  const previewItems = useMemo(
    () => [...ranked.map((r) => r.event), ...(showNearbyDivider ? nearbyRanked.map((r) => r.event) : [])],
    [ranked, nearbyRanked, showNearbyDivider],
  );
  const previewIndex = previewId ? previewItems.findIndex((e) => e.id === previewId) : -1;

  function openPreview(event: DiscoveryEvent) {
    record(event, "open");
    setPreviewId(event.id);
  }

  const personalised = ready && (hasInterest(profile) || location.mode !== "all");
  const chip = (active: boolean) =>
    "inline-flex min-h-9 shrink-0 items-center gap-1 rounded-full border px-3 text-xs font-semibold transition-colors " +
    (active ? "border-gold bg-gold text-ink" : "border-line bg-[var(--surface)] text-paper hover:border-gold");

  const nearbyShown = showNearbyDivider ? Math.max(PAGE, shown - ranked.length) : 0;

  return (
    <div className="-mx-4 -my-6 w-auto max-w-3xl md:mx-auto">
      <h1 className="sr-only">Explore events and people</h1>
      {tab === "events" && (
        <WelcomePlaceBanner
          className="mx-4 mb-3 mt-6"
          welcome={welcomeState.welcome}
          locating={locating}
          onUseGps={() => detect(false)}
        />
      )}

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

            <div className="mt-2 flex items-center gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" data-testid="explore-location-bar">
              <button
                type="button"
                onClick={() => detect(false)}
                aria-pressed={location.mode === "near"}
                className={chip(location.mode === "near")}
              >
                <LocateFixed className={"size-3.5 " + (locating ? "animate-pulse" : "")} aria-hidden="true" />
                {locating ? "Locating…" : location.mode === "near" ? "Near me · " + displayPlace(location) : "Near me"}
              </button>
              <div ref={cityRowRef} className="contents" role="group" aria-label="Choose a city">
                {pills.map((city) => {
                  const active = location.mode === "city" && placeLabel(location.city).toLowerCase() === city.toLowerCase();
                  return (
                    <button
                      key={city}
                      type="button"
                      onClick={() => {
                        setLocationNote("");
                        applyLocation({ mode: "city", city, radiusKm: activeRadius ?? DEFAULT_RADIUS_KM });
                      }}
                      aria-pressed={active}
                      className={chip(active)}
                    >
                      <MapPin className="size-3" aria-hidden="true" />
                      {city}
                    </button>
                  );
                })}
              </div>
            </div>

            <div
              className="mt-1.5 flex flex-wrap items-center gap-1.5"
              role="group"
              aria-label="Widen distance"
              data-testid="explore-widen-bar"
            >
              <span className="text-[11px] font-semibold text-muted">Widen:</span>
              {RADIUS_OPTIONS.map((opt) => {
                const active = opt.value === "all" ? location.mode === "all" : location.mode !== "all" && activeRadius === opt.value;
                return (
                  <button
                    key={String(opt.value)}
                    type="button"
                    aria-pressed={active}
                    onClick={() => selectRadius(opt.value)}
                    className={
                      "inline-flex min-h-8 shrink-0 items-center rounded-full border px-2.5 text-[11px] font-semibold transition-colors " +
                      (active ? "border-gold bg-gold text-ink" : "border-line bg-[var(--surface)] text-paper hover:border-gold")
                    }
                  >
                    {opt.label}
                  </button>
                );
              })}
              {loadingGeo && <span className="text-[11px] text-muted" role="status">Updating…</span>}
            </div>

            <p className="mt-1.5 text-[11px] text-muted" data-testid="explore-location-privacy">
              {LOCATION_PRIVACY_NOTE}
            </p>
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
          {matches.length === 0 && !showNearbyDivider ? (
            <div className="space-y-3 px-4 py-10 text-center">
              <p className="text-muted">
                {q
                  ? "No events match your search."
                  : quick !== "all"
                    ? "No events match this quick filter right now. Try All."
                    : location.mode !== "all"
                      ? "No upcoming events within " + (activeRadius ?? DEFAULT_RADIUS_KM) + " km of " + activeCityLabel + "."
                      : "No upcoming public events are listed right now."}
              </p>
              {location.mode !== "all" && !q && (
                <div className="flex flex-wrap justify-center gap-2">
                  {activeRadius !== 100 && (
                    <button type="button" onClick={() => selectRadius(100)} className={chip(false)}>
                      Widen to 100 km
                    </button>
                  )}
                  <button type="button" onClick={() => selectRadius("all")} className={chip(true)}>
                    Show All SA
                  </button>
                </div>
              )}
            </div>
          ) : (
            <>
              {matches.length > 0 && (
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

              {showNearbyDivider && (
                <>
                  <div
                    role="separator"
                    data-testid="explore-nearby-divider"
                    className="mx-4 my-4 flex items-center gap-3 text-xs text-muted"
                  >
                    <span className="h-px flex-1 bg-line" aria-hidden="true" />
                    <span className="text-center font-medium text-paper/85">
                      Nothing more in {activeCityLabel} — here&apos;s what&apos;s on in nearby cities
                    </span>
                    <span className="h-px flex-1 bg-line" aria-hidden="true" />
                  </div>
                  <ul
                    className="explore-float-grid grid grid-flow-dense grid-cols-3 gap-1 px-1 pb-2"
                    aria-label="Events in nearby cities"
                    data-testid="explore-nearby-grid"
                  >
                    {(() => {
                      const entries = infiniteItems(nearbyRanked, nearbyShown, nearbyLoop, (r) => r.event.id);
                      const layout = mosaicSlots(entries.length);
                      return entries.map(({ item: r, key: entryKey }, i) => {
                        const e = r.event;
                        const slot = layout[i];
                        const big = !!slot?.big;
                        return (
                          <li
                            key={entryKey}
                            data-id={e.id}
                            data-loop-key={entryKey}
                            data-infinite-loop-start={nearbyLoop && i === nearbyRanked.length ? "" : undefined}
                            className={"explore-float-cell " + (big ? "col-span-2 row-span-2" : "")}
                            style={
                              slot
                                ? {
                                    gridColumn: slot.colStart + " / span " + slot.colSpan,
                                    gridRow: slot.rowStart + " / span " + slot.rowSpan,
                                  }
                                : undefined
                            }
                          >
                            <button
                              type="button"
                              onClick={() => openPreview(e)}
                              className="explore-float-tile group relative block aspect-square w-full overflow-hidden rounded-md bg-input text-left"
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
                </>
              )}
            </>
          )}
          <InfiniteSentinel
            hasMore={
              showNearbyDivider
                ? hasInfiniteMore(nearbyShown, nearbyRanked.length, nearbyLoop)
                : hasInfiniteMore(shown, matches.length, loop)
            }
            batch={JSON.stringify([shown, q, quick, geoKey])}
            itemCount={showNearbyDivider ? nearbyRanked.length : matches.length}
            disabled={!ready || previewIndex >= 0 || (!showNearbyDivider && rotation.slots.length !== Math.min(shown, rankedIds.length))}
            onLoadMore={() =>
              setShown((n) =>
                showNearbyDivider
                  ? ranked.length + nextInfiniteCount(Math.max(PAGE, n - ranked.length), nearbyRanked.length, PAGE, nearbyLoop)
                  : nextInfiniteCount(n, matches.length, PAGE, loop),
              )
            }
            looping={showNearbyDivider ? nearbyLoop : loop}
            remaining={
              showNearbyDivider
                ? Math.max(0, nearbyRanked.length - nearbyShown)
                : Math.max(0, matches.length - shown)
            }
            onLoadAll={() => setShown(showNearbyDivider ? ranked.length + nearbyRanked.length : matches.length)}
            fallbackLabel={matches.length > shown ? "Show more (" + (matches.length - shown) + " left)" : "Show more"}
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
