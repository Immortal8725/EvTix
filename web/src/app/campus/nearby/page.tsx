"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { api, getToken, when } from "@/lib/api";
import {
  CITY_ZOOM,
  cityBubbles,
  coverageLine,
  distanceLabel,
  groupPins,
  heatSpotsOf,
  placeNote,
  RADII,
  radiusCentre,
  radiusLabel,
  SA_BOUNDS,
  SA_CENTRE,
  scopeSpots,
  spotVisible,
  type MapPayload,
  type MapSpot,
  type Scope,
} from "@/lib/nearby";
import { OsmMap } from "@/components/osm-map";

type Profile = {
  city?: string;
  affiliations?: string;
  campus?: string;
  campusVerified?: boolean;
};

const PAGE = 24;

export default function NearbyPage() {
  const router = useRouter();
  const [payload, setPayload] = useState<MapPayload | null>(null);
  const [profile, setProfile] = useState<Profile>({});
  const [scope, setScope] = useState<Scope>("all");
  const [city, setCity] = useState("");
  const [here, setHere] = useState<{ lat: number; lng: number } | null>(null);
  const [note, setNote] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [heat, setHeat] = useState(true);
  const [radius, setRadius] = useState<number | null>(null);
  const [venue, setVenue] = useState<string[] | null>(null);
  const [shownCount, setShownCount] = useState(PAGE);

  function load() {
    return api<MapPayload>("/api/v1/events/map")
      .then((r) => {
        setPayload(r);
        setNote("");
      })
      .catch(() => setNote("Events could not be loaded. The rest of Azantix still works."))
      .finally(() => setLoaded(true));
  }

  useEffect(() => {
    load();
    if (!getToken()) return;
    api<Profile>("/api/v1/users/me")
      .then((me) => setProfile(me))
      .catch(() => {});
  }, []);

  function allLocations() {
    setScope("all");
    setCity("");
    setHere(null);
    setRadius(null);
    setVenue(null);
    setShownCount(PAGE);
    setNote("Showing every upcoming event across South Africa.");
  }

  function pickCity(next: string) {
    setVenue(null);
    setShownCount(PAGE);
    if (!next) {
      allLocations();
      return;
    }
    setCity(next);
    setHere(null);
    setScope("city");
    setNote(`Showing ${next}.`);
  }

  function allow() {
    const geo = typeof navigator !== "undefined" ? navigator.geolocation : undefined;
    const fallback = () => {
      setHere(null);
      if (profile.city) pickCity(profile.city);
      else allLocations();
      setNote(profile.city ? `Location stayed off. Showing ${profile.city}, the city you saved.` : "Location stayed off. Showing every upcoming event.");
    };
    if (!geo) {
      fallback();
      return;
    }
    geo.getCurrentPosition(
      (pos) => {
        setHere({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setScope("here");
        setVenue(null);
        setShownCount(PAGE);
        setNote("Showing events near you for this visit. This position is not saved.");
      },
      fallback,
      { enableHighAccuracy: false, maximumAge: 0, timeout: 8000 },
    );
  }

  function useSavedCity() {
    if (profile.city?.trim()) pickCity(profile.city.trim());
    else setNote("Sign in and save a city on Campus to use this. Or pick a city from the list.");
  }

  async function mark(slug: string, id: string | undefined, want: boolean) {
    if (!id || !getToken()) {
      router.push("/login");
      return;
    }
    try {
      const result = await api<{ interestedCount: number; interested: boolean }>(`/api/v1/events/${id}/interest`, {
        method: "POST",
        body: JSON.stringify({ interested: want }),
      });
      setPayload((current) =>
        current
          ? {
              ...current,
              spots: current.spots.map((item) =>
                item.slug === slug ? { ...item, interestedCount: result.interestedCount, interested: result.interested } : item,
              ),
            }
          : current,
      );
    } catch (err) {
      setNote((err as Error).message);
    }
  }

  const visible = useMemo<MapSpot[]>(
    () =>
      (payload?.spots || []).filter((s) =>
        spotVisible(s, !!profile.campusVerified, profile.campus || "", profile.affiliations || ""),
      ),
    [payload, profile.campusVerified, profile.campus, profile.affiliations],
  );


  const cityList = (payload?.cities || []).filter((c) => c.city && c.lat != null);
  const known = cityList.find((c) => c.city.toLowerCase() === city.trim().toLowerCase());
  const cityMid: [number, number] = known ? [known.lat as number, known.lng as number] : radiusCentre(null, city);

  const scoped = useMemo(
    () => scopeSpots(visible, scope, { city, cityCentre: cityMid, here, radiusKm: radius }),
    // cityMid follows city and the loaded list
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [visible, scope, city, here, radius],
  );
  const listedAll = venue ? scoped.filter((s) => venue.includes(s.slug)) : scoped;
  const listed = [...listedAll].sort((a, b) => (a.startDateTime || "").localeCompare(b.startDateTime || ""));
  const pins = useMemo(() => groupPins(scoped), [scoped]);
  const bubbles = useMemo(() => (scope === "all" ? cityBubbles(scoped, payload?.cities || []) : []), [scope, scoped, payload]);
  const heatSpots = useMemo(() => (heat ? heatSpotsOf(scoped) : []), [heat, scoped]);

  const [centerLat, centerLng]: [number, number] =
    scope === "here" && here ? [here.lat, here.lng] : scope === "city" ? cityMid : SA_CENTRE;
  const wideView = scope === "all";

  return (
    <div className="day mx-auto max-w-3xl space-y-5 p-6">
      <p className="text-xs uppercase tracking-[0.2em] text-paper/70">Map</p>
      <h1 className="font-display text-5xl">{wideView ? "Events across South Africa" : scope === "here" ? "Events close to you" : `Events in ${city}`}</h1>
      <p>
        Every upcoming public event, plus campus activities that match what you already follow. Free and paid both appear, and so do events
        whose tickets are sold elsewhere. A pin opens the event. Heat is warmer where more events sit together and where more people are
        interested. Allowing location is optional. If you skip it, you still see the whole country.
      </p>
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          aria-pressed={scope === "all"}
          className={`rounded-full px-5 py-2.5 text-sm font-semibold ${scope === "all" ? "bg-gold text-ink" : "day-outline"}`}
          onClick={allLocations}
        >
          All locations
        </button>
        <button
          type="button"
          aria-pressed={scope === "here"}
          className={`rounded-full px-5 py-2.5 text-sm font-semibold ${scope === "here" ? "bg-gold text-ink" : "day-outline"}`}
          onClick={allow}
        >
          Near me
        </button>
        <button type="button" className="rounded-full px-5 py-2.5 text-sm font-semibold day-outline" onClick={useSavedCity}>
          My saved city
        </button>
        <button
          type="button"
          aria-pressed={heat}
          className={`rounded-full px-5 py-2.5 text-sm font-semibold ${heat ? "bg-ember text-ink" : "day-outline"}`}
          onClick={() => setHeat((on) => !on)}
        >
          {heat ? "Heat on" : "Heat off"}
        </button>
      </div>
      <label className="block space-y-1.5">
        <span className="text-xs uppercase tracking-[0.18em] text-paper/70">City</span>
        <select
          value={scope === "city" ? city : ""}
          onChange={(e) => pickCity(e.target.value)}
          className="w-full rounded-2xl border border-[#7f867c] bg-white px-4 py-3 outline-none"
        >
          <option value="">All cities</option>
          {cityList.map((c) => (
            <option key={c.city} value={c.city}>
              {c.city} ({c.count})
            </option>
          ))}
        </select>
      </label>
      {!wideView && (
        <div className="chip-row" role="group" aria-label="Distance">
          {RADII.map((r) => (
            <button
              key={String(r)}
              type="button"
              aria-pressed={radius === r}
              onClick={() => setRadius(r)}
              className={`chip ${radius === r ? "bg-gold text-ink border-gold" : ""}`}
            >
              {radiusLabel(r)}
            </button>
          ))}
        </div>
      )}
      {note && <p className="text-sm">{note}</p>}
      <OsmMap
        radiusKm={wideView ? null : radius}
        centerLat={centerLat}
        centerLng={centerLng}
        bounds={wideView ? SA_BOUNDS : null}
        heightClass={wideView ? "h-[460px]" : "h-[420px]"}
        cityZoom={CITY_ZOOM}
        bubbles={bubbles}
        onCity={pickCity}
        pins={pins.map((g) => ({
          slug: g.slugs[0],
          title: g.events > 1 ? g.venueName || g.title : g.title,
          lat: g.lat,
          lng: g.lng,
          interested: g.interested,
          events: g.events,
          slugs: g.slugs,
        }))}
        heat={heatSpots}
        onGroup={(slugs) => {
          setVenue(slugs);
          setShownCount(PAGE);
        }}
        onOpen={(slug) => router.push(`/events/${slug}`)}
      />
      {payload && <p className="text-sm font-semibold">{coverageLine(payload, (payload.cities || []).length)}</p>}
      <p className="text-xs text-paper/70">
        Map tiles © OpenStreetMap. Heat uses the interest count, and events with no pinned venue glow at their city centre. Your position is
        not kept, and it does not send a notice.
      </p>
      {!loaded && <p>Loading events…</p>}
      {loaded && !payload && (
        <div className="card space-y-2 p-4 text-center">
          <p>The map could not load events just now.</p>
          <button type="button" className="rounded-full bg-gold px-4 py-2 text-sm font-semibold text-ink" onClick={() => load()}>
            Try again
          </button>
        </div>
      )}
      {loaded && payload && listed.length === 0 && (
        <div className="card space-y-2 p-4 text-center">
          <p>{scope === "here" ? `No upcoming events within ${radius ?? 25} km.` : "No upcoming events in this view."}</p>
          <button type="button" className="rounded-full bg-gold px-4 py-2 text-sm font-semibold text-ink" onClick={allLocations}>
            Show all locations
          </button>
        </div>
      )}
      {venue && (
        <p className="text-sm">
          Showing {listed.length} event{listed.length === 1 ? "" : "s"} at this venue.{" "}
          <button type="button" className="underline" onClick={() => setVenue(null)}>
            Show everything on the map
          </button>
        </p>
      )}
      <div className="space-y-3">
        {listed.slice(0, shownCount).map((event) => {
          const near = (event as MapSpot & { distanceKm?: number }).distanceKm;
          const approx = placeNote(event);
          return (
            <div key={event.slug} className="card block p-4">
              <Link href={`/events/${event.slug}`} className="block">
                <p className="text-xs uppercase tracking-[0.16em] text-paper/70">{event.activity || event.city}</p>
                <h2 className="font-display text-3xl">{event.title}</h2>
                <p className="text-sm">
                  {event.venueName} · {event.city}
                  {event.startDateTime ? ` · ${when(event.startDateTime)}` : ""}
                  {near != null ? ` · ${distanceLabel(near)}` : ""}
                </p>
                <p className="mt-2 text-sm font-semibold">
                  {event.admission === "external"
                    ? "Tickets sold elsewhere"
                    : event.admission === "free"
                      ? "Free"
                      : event.admission === "free-and-paid"
                        ? "Free and paid"
                        : "Paid"}
                  {" · "}
                  {event.interestedCount} interested
                </p>
                {approx && <p className="mt-1 text-xs text-paper/70">{approx}</p>}
              </Link>
              <button
                type="button"
                className="mt-3 rounded-full bg-gold px-4 py-2 text-sm font-semibold text-ink"
                onClick={() => mark(event.slug, event.id, !event.interested)}
              >
                {event.interested ? "Interested" : "Mark interested"}
              </button>
            </div>
          );
        })}
      </div>
      {listed.length > shownCount && (
        <div className="text-center">
          <button
            type="button"
            className="rounded-full px-5 py-2.5 text-sm font-semibold day-outline"
            onClick={() => setShownCount((n) => n + PAGE)}
          >
            Show more ({listed.length - shownCount} left)
          </button>
        </div>
      )}
    </div>
  );
}
