import { Navigation } from "lucide-react";
import { buildDirectionsUrl, type MapTarget } from "@/lib/maps";

/**
 * "Get directions" opens Google Maps turn-by-turn to the pin (or the saved Maps link / venue search).
 * Renders nothing when there is no location to point at.
 */
export function GetDirectionsLink({
  latitude,
  longitude,
  lat,
  lng,
  mapsUrl,
  venue,
  city,
  className = "",
  label = "Get directions",
}: MapTarget & { lat?: number | string | null; lng?: number | string | null; className?: string; label?: string }) {
  const href = buildDirectionsUrl({
    latitude: latitude ?? lat,
    longitude: longitude ?? lng,
    mapsUrl,
    venue,
    city,
  });
  if (!href) return null;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      data-testid="get-directions"
      className={
        "inline-flex min-h-10 items-center gap-1.5 rounded-full border border-[#C5A880]/70 bg-[#C5A880]/10 px-4 text-sm font-semibold text-[var(--gold-text)] hover:bg-[#C5A880]/20 " +
        className
      }
    >
      <Navigation className="size-4" aria-hidden="true" />
      {label}
    </a>
  );
}
