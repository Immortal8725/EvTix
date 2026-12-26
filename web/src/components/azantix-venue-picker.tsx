"use client";

import { useEffect, useId, useState } from "react";
import { Store } from "lucide-react";
import { browseShops, type ShopSummary } from "@/lib/shops";

export type AzantixVenue = {
  id: string;
  name: string;
  city: string;
  latitude: number | null;
  longitude: number | null;
  mapsUrl: string | null;
};

function hasPlace(s: ShopSummary): boolean {
  return !!(s.city && s.city.trim()) || (s.latitude != null && s.longitude != null) || !!s.mapsUrl;
}

/**
 * Optional "Pick a venue on Azantix" dropdown. Lists registered Azantix profiles (restaurants,
 * lounges, churches, shops, services) that have a city, GPS pin or Google Maps link.
 * Typing a venue that is not on Azantix still works exactly as before.
 */
export function AzantixVenuePicker({ onPick }: { onPick: (venue: AzantixVenue) => void }) {
  const id = useId();
  const [venues, setVenues] = useState<AzantixVenue[]>([]);
  const [choice, setChoice] = useState("");
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let alive = true;
    browseShops()
      .then((res) => {
        if (!alive) return;
        const list = (res.shops || [])
          .filter((s) => s.active !== false && hasPlace(s))
          .map((s) => ({
            id: s.id,
            name: s.name,
            city: s.city || "",
            latitude: s.latitude != null ? Number(s.latitude) : null,
            longitude: s.longitude != null ? Number(s.longitude) : null,
            mapsUrl: s.mapsUrl || null,
          }))
          .sort((a, b) => a.name.localeCompare(b.name));
        setVenues(list);
      })
      .catch(() => undefined)
      .finally(() => alive && setLoaded(true));
    return () => {
      alive = false;
    };
  }, []);

  if (loaded && venues.length === 0) return null;

  return (
    <label className="block space-y-1" htmlFor={id} data-testid="azantix-venue-picker">
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-paper">
        <Store className="size-3.5 text-[var(--gold-text)]" aria-hidden="true" />
        Pick a venue on Azantix (optional)
      </span>
      <select
        id={id}
        value={choice}
        onChange={(e) => {
          const v = venues.find((x) => x.id === e.target.value);
          setChoice(e.target.value);
          if (v) onPick(v);
        }}
        className="min-h-11 w-full rounded-xl border border-line bg-[var(--surface)] px-3.5 py-2.5 text-sm text-paper focus:border-gold focus:outline-none"
      >
        <option value="">{loaded ? "Choose a registered venue to fill it in…" : "Loading venues…"}</option>
        {venues.map((v) => (
          <option key={v.id} value={v.id}>
            {v.name}
            {v.city ? ` · ${v.city}` : ""}
            {v.latitude != null && v.longitude != null ? " · map pin saved" : ""}
          </option>
        ))}
      </select>
      <span className="block text-xs text-muted">Fills in the venue, city and map pin in one tap. Not listed? Just type the venue below.</span>
    </label>
  );
}
