"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { api, getToken, when } from "@/lib/api";
import { cityCenter, distanceLabel, heatWeight, pins, RADII, showEvent, radiusCentre, radiusLabel, radiusQuery, withinRadius, type MapEvent } from "@/lib/nearby";
import { OsmMap } from "@/components/osm-map";

type ApiEvent = {
  id?: string;
  slug: string;
  title: string;
  interestedCount?: number;
  interested?: boolean;
  city?: string;
  lat?: number | null;
  lng?: number | null;
  campus?: string;
  activity?: string;
  studentGated?: boolean;
  venueName?: string;
  startDateTime?: string;
  ticketTypes?: { price?: number | string }[];
};

type Profile = {
  city?: string;
  affiliations?: string;
  campus?: string;
  campusVerified?: boolean;
};

function admissionOf(prices: number[]): MapEvent["admission"] {
  if (!prices.length) return "paid";
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  if (max === 0) return "free";
  if (min === 0) return "free-and-paid";
  return "paid";
}

export default function NearbyPage() {
  const router = useRouter();
  const [events, setEvents] = useState<ApiEvent[]>([]);
  const [profile, setProfile] = useState<Profile>({});
  const [city, setCity] = useState("");
  const [mode, setMode] = useState<"city" | "here">("city");
  const [here, setHere] = useState<{ lat: number; lng: number } | null>(null);
  const [note, setNote] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [heat, setHeat] = useState(true);
  const [radius, setRadius] = useState<number | null>(null);
  const [nearIds, setNearIds] = useState<Record<string, number> | null>(null);

  useEffect(() => {
    api<{ events: ApiEvent[] }>("/api/v1/events")
      .then((r) => setEvents(r.events || []))
      .catch(() => setNote("Events could not be loaded. The rest of Azantix still works."))
      .finally(() => setLoaded(true));
    if (!getToken()) return;
    api<Profile>("/api/v1/users/me")
      .then((me) => {
        setProfile(me);
        setCity((current) => current || me.city || "");
      })
      .catch(() => {});
  }, []);

  function allow() {
    const geo = typeof navigator !== "undefined" ? navigator.geolocation : undefined;
    if (!geo) {
      setHere(null);
      setMode("city");
      setNote("Location stayed off. Showing the city you saved.");
      return;
    }
    geo.getCurrentPosition(
      (pos) => {
        setHere({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setMode("here");
        setNote("Showing events near you for this visit. This position is not saved.");
      },
      () => {
        setHere(null);
        setMode("city");
        setNote("Location stayed off. Showing the city you saved.");
      },
      { enableHighAccuracy: false, maximumAge: 0, timeout: 8000 },
    );
  }

  function useCity() {
    setHere(null);
    setMode("city");
    setNote(city.trim() ? `Showing ${city.trim()}.` : "Type the city you already use on Campus.");
  }

  const mapped = useMemo<MapEvent[]>(
    () =>
      events.map((event) => {
        const prices = (event.ticketTypes || []).map((t) => Number(t.price || 0));
        const admission = admissionOf(prices);
        return {
          slug: event.slug,
          title: event.title,
          city: event.city || "",
          lat: event.lat == null ? null : Number(event.lat),
          lng: event.lng == null ? null : Number(event.lng),
          campusOnly: !!event.studentGated,
          campus: event.campus || "",
          activity: event.activity || "",
          free: admission === "free",
          admission,
          venueName: event.venueName || "",
        };
      }),
    [events],
  );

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
      setEvents((current) =>
        current.map((item) =>
          item.slug === slug ? { ...item, interestedCount: result.interestedCount, interested: result.interested } : item,
        ),
      );
    } catch (err) {
      setNote((err as Error).message);
    }
  }

  const centre = radiusCentre(mode === "here" ? here : null, city);
  const centreKey = `${centre[0]},${centre[1]},${radius}`;
  useEffect(() => {
    if (radius == null) {
      setNearIds(null);
      return;
    }
    // Server does the radius search; if it fails we fall back to the same maths on this phone.
    api<{ events: { slug: string; distanceKm?: number }[]; radiusKm?: number }>(`/api/v1/events?${radiusQuery(centre, radius)}`)
      // An older API ignores the radius; only trust a reply that says it applied one.
      .then((d) => setNearIds(d.radiusKm == null ? null : Object.fromEntries(d.events.map((e) => [e.slug, e.distanceKm ?? 0]))))
      .catch(() => setNearIds(null));
    // centreKey covers centre and radius
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [centreKey]);

  const byRadius =
    radius == null
      ? null
      : nearIds
        ? mapped.filter((e) => e.slug in nearIds).map((e) => ({ ...e, distanceKm: nearIds[e.slug] }))
        : withinRadius(mapped, centre, radius);
  const shown: (MapEvent & { distanceKm?: number })[] = byRadius
    ? byRadius.filter((e) => showEvent(e, !!profile.campusVerified, profile.campus || "", profile.affiliations || ""))
    : pins(
    mode === "here" ? here?.lat ?? null : null,
    mode === "here" ? here?.lng ?? null : null,
    city,
    !!profile.campusVerified,
    profile.campus || "",
    profile.affiliations || "",
    mapped,
  );
  const listed = shown.map((event) => {
    const raw = events.find((item) => item.slug === event.slug);
    return {
      ...event,
      id: raw?.id,
      interestedCount: raw?.interestedCount ?? 0,
      interested: !!raw?.interested,
    };
  });
  const [centerLat, centerLng] = radius != null ? centre : mode === "here" && here ? [here.lat, here.lng] : cityCenter(city);

  return (
    <div className="day mx-auto max-w-3xl space-y-5 p-6">
      <p className="text-xs uppercase tracking-[0.2em] text-ink/70">Nearby</p>
      <h1 className="font-display text-5xl">Events close to you</h1>
      <p>
        Public events, plus campus activities that match what you already follow. Free and paid both appear. A pin opens the event.
        Heat is warmer where more people are interested, and where those events sit together. If you skip location, the map uses the city you saved.
      </p>
      <div className="flex flex-wrap gap-3">
        <button type="button" className="rounded-full bg-gold px-5 py-2.5 text-sm font-semibold text-ink" onClick={allow}>
          Allow location
        </button>
        <button type="button" className="rounded-full border border-ink/30 px-5 py-2.5 text-sm font-semibold text-ink" onClick={useCity}>
          Use my saved city
        </button>
        <button
          type="button"
          aria-pressed={heat}
          className={`rounded-full px-5 py-2.5 text-sm font-semibold ${heat ? "bg-ember text-ink" : "border border-ink/30 text-ink"}`}
          onClick={() => setHeat((on) => !on)}
        >
          {heat ? "Heat on" : "Heat off"}
        </button>
      </div>
      <label className="block space-y-1.5">
        <span className="text-xs uppercase tracking-[0.18em] text-ink/70">Saved city</span>
        <input
          value={city}
          onChange={(e) => setCity(e.target.value)}
          placeholder="Cape Town"
          className="w-full rounded-2xl border border-ink/20 bg-white px-4 py-3 text-ink outline-none"
        />
      </label>
      <div className="chip-row" role="group" aria-label="Distance">
        {RADII.map((r) => (
          <button key={String(r)} type="button" aria-pressed={radius === r} onClick={() => setRadius(r)}
            className={`chip ${radius === r ? "bg-gold text-ink border-gold" : ""}`}>
            {radiusLabel(r)}
          </button>
        ))}
      </div>
      {note && <p className="text-sm">{note}</p>}
      <OsmMap
        radiusKm={radius}
        centerLat={centerLat}
        centerLng={centerLng}
        pins={listed.map((event) => ({
          slug: event.slug,
          title: event.title,
          lat: event.lat as number,
          lng: event.lng as number,
          interested: event.interestedCount,
        }))}
        heat={
          heat
            ? listed.map((event) => ({
                lat: event.lat as number,
                lng: event.lng as number,
                weight: heatWeight(event.interestedCount),
              }))
            : []
        }
        onOpen={(slug) => router.push(`/events/${slug}`)}
      />
      <p className="text-xs text-ink/70">
        Map tiles © OpenStreetMap. Heat uses these pins and the interest count. Your position is not kept, and it does not send a notice.
      </p>
      {!loaded && <p>Loading events…</p>}
      {loaded && listed.length === 0 && (
        <div className="card space-y-2 p-4 text-center">
          <p>{radius != null ? `No pinned events within ${radius} km.` : "No pinned events in this view. An organiser pin is what places an event on the map."}</p>
          {radius != null && (
            <button type="button" className="rounded-full bg-gold px-4 py-2 text-sm font-semibold text-ink" onClick={() => setRadius(null)}>
              Clear filters
            </button>
          )}
        </div>
      )}
      <div className="space-y-3">
        {listed.map((event) => {
          const raw = events.find((item) => item.slug === event.slug);
          return (
            <div key={event.slug} className="card block p-4">
              <Link href={`/events/${event.slug}`} className="block">
                <p className="text-xs uppercase tracking-[0.16em] text-ink/60">{event.activity || event.city}</p>
                <h2 className="font-display text-3xl">{event.title}</h2>
                <p className="text-sm">
                  {event.venueName} · {event.city}
                  {raw?.startDateTime ? ` · ${when(raw.startDateTime)}` : ""}
                  {event.distanceKm != null ? ` · ${distanceLabel(event.distanceKm)}` : ""}
                </p>
                <p className="mt-2 text-sm font-semibold">
                  {event.admission === "free" ? "Free" : event.admission === "free-and-paid" ? "Free and paid" : "Paid"}
                  {" · "}
                  {event.interestedCount} interested
                </p>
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
    </div>
  );
}
