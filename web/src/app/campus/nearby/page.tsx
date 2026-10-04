"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { api, getToken, when } from "@/lib/api";
import { cityCenter, pins, type MapEvent } from "@/lib/nearby";
import { OsmMap } from "@/components/osm-map";

type ApiEvent = {
  slug: string;
  title: string;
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

  useEffect(() => {
    api<{ events: ApiEvent[] }>("/api/v1/events")
      .then((r) => setEvents(r.events || []))
      .catch(() => setNote("Events could not be loaded. The rest of EvTix still works."))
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

  const shown = pins(
    mode === "here" ? here?.lat ?? null : null,
    mode === "here" ? here?.lng ?? null : null,
    city,
    !!profile.campusVerified,
    profile.campus || "",
    profile.affiliations || "",
    mapped,
  );
  const [centerLat, centerLng] =
    mode === "here" && here ? [here.lat, here.lng] : cityCenter(city);

  return (
    <div className="day mx-auto max-w-3xl space-y-5 p-6">
      <p className="text-xs uppercase tracking-[0.2em] text-ink/70">Nearby</p>
      <h1 className="font-display text-5xl">Events close to you</h1>
      <p>
        Public events, plus campus activities that match what you already follow. Free and paid both appear. A pin opens the event.
        If you skip location, the map uses the city you saved.
      </p>
      <div className="flex flex-wrap gap-3">
        <button type="button" className="rounded-full bg-gold px-5 py-2.5 text-sm font-semibold text-ink" onClick={allow}>
          Allow location
        </button>
        <button type="button" className="rounded-full border border-ink/30 px-5 py-2.5 text-sm font-semibold text-ink" onClick={useCity}>
          Use my saved city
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
      {note && <p className="text-sm">{note}</p>}
      <OsmMap
        centerLat={centerLat}
        centerLng={centerLng}
        pins={shown.map((event) => ({ slug: event.slug, title: event.title, lat: event.lat as number, lng: event.lng as number }))}
        onOpen={(slug) => router.push(`/events/${slug}`)}
      />
      <p className="text-xs text-ink/70">Map tiles © OpenStreetMap. Your position is used to draw this map and is not kept.</p>
      {!loaded && <p>Loading events…</p>}
      {loaded && shown.length === 0 && <p>No pinned events in this view. An organiser pin is what places an event on the map.</p>}
      <div className="space-y-3">
        {shown.map((event) => {
          const raw = events.find((item) => item.slug === event.slug);
          return (
            <Link key={event.slug} href={`/events/${event.slug}`} className="card block p-4">
              <p className="text-xs uppercase tracking-[0.16em] text-ink/60">{event.activity || event.city}</p>
              <h2 className="font-display text-3xl">{event.title}</h2>
              <p className="text-sm">
                {event.venueName} · {event.city}
                {raw?.startDateTime ? ` · ${when(raw.startDateTime)}` : ""}
              </p>
              <p className="mt-2 text-sm font-semibold">
                {event.admission === "free" ? "Free" : event.admission === "free-and-paid" ? "Free and paid" : "Paid"}
              </p>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
