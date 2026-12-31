"use client";

import { InfiniteList } from "@/components/infinite-list";
import Link from "next/link";
import { EventLikeButton } from "@/components/event-like-button";
import { useId, useMemo, useState } from "react";
import { money, when } from "@/lib/api";
import type { Event } from "@/lib/server";
import { Banner } from "@/components/banner";
import { Badge } from "@/components/ui";
import { browse, CATS, filtersOn, PLACES } from "@/lib/browse";
import { distanceLabel, RADII, radiusLabel } from "@/lib/nearby";
import { useT } from "@/lib/i18n";
import { cardPriceText } from "@/lib/listing";

export function EventBrowse({ events, initialQuery = "", searchId }: { events: Event[]; initialQuery?: string; searchId?: string }) {
  const { t } = useT();
  const inputId = useId();
  const [cat, setCat] = useState("all");
  const [place, setPlace] = useState("all");
  const [q, setQ] = useState(initialQuery);
  const [radius, setRadius] = useState<number | null>(null);
  // Live position stays in memory for this visit only. It is never saved or sent.
  const [here, setHere] = useState<{ lat: number; lng: number } | null>(null);
  const [geoNote, setGeoNote] = useState("");
  const filtered = useMemo(
    () => browse(events, place, cat, q, { radiusKm: radius, here }),
    [events, cat, q, place, radius, here],
  );
  const centreName = here ? "you" : PLACES.find((p) => p.id === place && "match" in p)?.label || "Pretoria";
  const locate = () => {
    const geo = typeof navigator !== "undefined" ? navigator.geolocation : undefined;
    if (!geo) return setGeoNote("Location is off. Distances use the city you picked.");
    geo.getCurrentPosition(
      (pos) => {
        setHere({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setGeoNote("Using your location for this visit only. It is not saved.");
        setRadius((r) => r ?? 25);
      },
      () => setGeoNote("Location is off. Distances use the city you picked."),
      { enableHighAccuracy: false, maximumAge: 0, timeout: 8000 },
    );
  };
  const clear = () => {
    setRadius(null);
    setCat("all");
    setPlace("all");
    setQ("");
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3">
        <label htmlFor={searchId ?? inputId} className="font-display text-2xl">{t("browse.searchLabel")}</label>
        <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
          <input
            id={searchId ?? inputId}
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t("browse.search")}
            className="min-h-12 min-w-0 basis-full scroll-mt-24 rounded-xl border border-line bg-input px-4 py-2.5 text-base focus:border-gold/70 sm:flex-1"
          />
          <div className="flex items-center gap-2">
            <Link href="/explore" className="inline-flex min-h-11 items-center rounded-xl border border-line px-3 text-sm font-semibold text-paper hover:border-gold">
              Filters
            </Link>
            <Link href="/campus/nearby" className="inline-flex min-h-11 items-center rounded-xl border border-line px-3 text-sm font-semibold text-paper hover:border-gold">
              Map
            </Link>
          </div>
        </div>
        <div className="chip-row" role="group" aria-label="Filters: where, distance and what">
          {PLACES.map((p) => (
            <button
              key={p.id}
              onClick={() => setPlace(p.id)}
              aria-pressed={place === p.id}
              className={`chip ${place === p.id ? "bg-gold text-ink border-gold" : ""}`}
            >
              {p.label}
            </button>
          ))}
          <span aria-hidden="true" className="self-center text-muted">|</span>
          <button onClick={locate} aria-pressed={!!here} className={`chip ${here ? "bg-paper text-ink border-paper" : ""}`}>
            Near me
          </button>
          {RADII.map((r) => (
            <button
              key={String(r)}
              onClick={() => setRadius(r)}
              aria-pressed={radius === r}
              className={`chip ${radius === r ? "bg-gold text-ink border-gold" : ""}`}
            >
              {radiusLabel(r)}
            </button>
          ))}
          <span aria-hidden="true" className="self-center text-muted">|</span>
          {CATS.map((c) => (
            <button
              key={c.id}
              onClick={() => setCat(c.id)}
              aria-pressed={cat === c.id}
              className={`chip ${cat === c.id ? "bg-paper text-ink border-paper" : ""}`}
            >
              {c.label}
            </button>
          ))}
        </div>
        {radius != null && (
          <p className="text-sm text-paper/70">
            Within {radius} km of {centreName}. {geoNote}
          </p>
        )}
      </div>
      {filtered.length === 0 && (
        <div className="card space-y-3 p-6 text-center">
          <p className="font-display text-2xl">{t("browse.empty")}</p>
          <p className="text-paper/70">
            {filtersOn(place, cat, q, radius) ? radius != null ? `No events within ${radius} km. Try a wider distance.` : "No events match these filters. Try another city or category." : "New events are on the way. Check back soon."}
          </p>
          {filtersOn(place, cat, q, radius) && (
            <button onClick={clear} className="rounded-full bg-action px-5 py-2 font-semibold text-action-fg">{t("browse.clear")}</button>
          )}
        </div>
      )}
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        <InfiniteList resetKey={JSON.stringify([cat, place, q, radius])} pageSize={12}>
          {filtered.map((e) => {
          const from = (e.ticketTypes || []).filter((t) => !t.soldOut).map((t) => Number(t.price));
          const cur = e.currency || "ZAR";
          return (
            <article key={e.id} className="card flex min-w-0 flex-col overflow-hidden hover:border-gold/70">
            <Link href={`/events/${e.slug}`} className="group flex flex-1 flex-col">
              <div className="relative h-36 bg-black/40 sm:h-44">
                <Banner src={e.bannerImageUrl} title={e.title} className="h-full" />
                <div className="absolute left-3 top-3 flex flex-wrap gap-2">
                  <Badge>{e.category}</Badge>
                  {e.country && e.country !== "ZA" && <Badge tone="moss">{e.country}</Badge>}
                  {e.campus && <Badge tone="mute">{e.campus}</Badge>}
                  {e.soldOut && e.listingType !== "external" && <Badge tone="danger">{t("event.soldOut")}</Badge>}
                </div>
              </div>
              <div className="flex flex-1 flex-col gap-2 p-4">
                <time dateTime={e.startDateTime} className="text-sm font-semibold text-muted">{when(e.startDateTime)}</time>
                <h2 className="font-display text-2xl leading-tight break-words">{e.title}</h2>
                <p className="mb-2 break-words text-sm text-muted">
                  {[e.venueName, e.city].filter(Boolean).join(" · ")}
                  {e.distanceKm != null && <> · {distanceLabel(e.distanceKm)}</>}
                </p>
                <div className="mt-auto flex items-baseline justify-between gap-3 border-t border-line pt-3 text-sm">
                  <p className="font-bold text-paper">
                    {cardPriceText(e, from.length ? Math.min(...from) : null, (n) => money(n, cur))}
                  </p>
                  <span aria-hidden="true" className="shrink-0 font-semibold text-muted group-hover:text-paper">View event →</span>
                </div>
              </div>
            </Link>
              <div className="flex justify-end px-4 pb-4">
                <EventLikeButton eventId={e.id} />
              </div>
            </article>
          );
        })}
        </InfiniteList>
      </div>
    </div>
  );
}
