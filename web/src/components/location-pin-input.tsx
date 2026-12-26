"use client";

import { useId, useState } from "react";
import { Crosshair, ExternalLink, Link2, Loader2, MapPin, X } from "lucide-react";
import {
  buildMapPinUrl,
  parseGoogleMapsInput,
  roundCoord,
  sanitizeGoogleMapsUrl,
} from "@/lib/maps";

export type LocationPinValue = {
  latitude: number | null;
  longitude: number | null;
  mapsUrl: string | null;
};

export const EMPTY_PIN: LocationPinValue = { latitude: null, longitude: null, mapsUrl: null };

/**
 * Optional location pin: one tap to use the phone's GPS, or paste a Google Maps share link.
 * Kept compact so quick setup stays effortless.
 */
export function LocationPinInput({
  value,
  onChange,
  label = "Location pin (optional)",
  venue,
  city,
}: {
  value: LocationPinValue;
  onChange: (next: LocationPinValue) => void;
  label?: string;
  venue?: string | null;
  city?: string | null;
}) {
  const id = useId();
  const [link, setLink] = useState("");
  const [locating, setLocating] = useState(false);
  const [message, setMessage] = useState<{ tone: "error" | "info"; text: string } | null>(null);

  const hasPoint = value.latitude != null && value.longitude != null;
  const hasLink = !!value.mapsUrl;
  const preview = buildMapPinUrl({ ...value, venue, city });

  function useCurrentLocation() {
    setMessage(null);
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setMessage({ tone: "error", text: "This device can't share its location. Paste the venue's Google Maps link instead." });
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        onChange({
          latitude: roundCoord(pos.coords.latitude),
          longitude: roundCoord(pos.coords.longitude),
          mapsUrl: value.mapsUrl,
        });
        setMessage({ tone: "info", text: "Pin set to where you are now." });
      },
      (err) => {
        setLocating(false);
        const text =
          err.code === err.PERMISSION_DENIED
            ? "Location permission was denied. Paste the venue's Google Maps link instead."
            : "Couldn't get your location right now. Paste the venue's Google Maps link instead.";
        setMessage({ tone: "error", text });
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  }

  function applyLink(raw: string) {
    setLink(raw);
    const text = raw.trim();
    if (!text) {
      setMessage(null);
      return;
    }
    const point = parseGoogleMapsInput(text);
    const safe = sanitizeGoogleMapsUrl(text);
    if (point) {
      onChange({ latitude: roundCoord(point.lat), longitude: roundCoord(point.lng), mapsUrl: safe ?? value.mapsUrl });
      setMessage({ tone: "info", text: "Pin found in that Google Maps link." });
      return;
    }
    if (safe) {
      // Short share links (maps.app.goo.gl) don't carry coordinates; keep the link itself.
      onChange({ latitude: value.latitude, longitude: value.longitude, mapsUrl: safe });
      setMessage({ tone: "info", text: "Google Maps link saved." });
      return;
    }
    setMessage({
      tone: "error",
      text: "That doesn't look like a Google Maps link. Paste a link like https://maps.app.goo.gl/… or coordinates like -25.7479, 28.2293.",
    });
  }

  function clear() {
    onChange(EMPTY_PIN);
    setLink("");
    setMessage(null);
  }

  return (
    <div className="space-y-2 rounded-xl border border-line bg-card p-3" data-testid="location-pin-input">
      <div className="flex items-center gap-1.5 text-xs font-semibold text-paper">
        <MapPin className="size-3.5 text-[var(--gold-text)]" aria-hidden="true" />
        {label}
      </div>

      <div className="flex flex-col gap-1.5">
        <button
          type="button"
          onClick={useCurrentLocation}
          disabled={locating}
          data-testid="use-current-location"
          className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-[#C5A880]/60 bg-[var(--surface)] px-4 text-sm font-semibold text-paper hover:border-[#C5A880] disabled:opacity-60 sm:w-auto sm:self-start"
        >
          {locating ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Crosshair className="size-4 text-[var(--gold-text)]" aria-hidden="true" />}
          {locating ? "Finding your location…" : "Use my current location"}
        </button>
        <p className="text-xs leading-snug text-muted" data-testid="location-pin-tip">
          Only tap “Use my current location” when you are at the venue; if you are setting up from somewhere else, like home, paste the venue’s Google Maps share link instead.
        </p>
      </div>

      <label className="block space-y-1" htmlFor={id}>
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted">
          <Link2 className="size-3.5" aria-hidden="true" />
          Paste Google Maps link
        </span>
        <input
          id={id}
          type="text"
          inputMode="url"
          autoComplete="off"
          value={link}
          onChange={(e) => applyLink(e.target.value)}
          onPaste={(e) => {
            const pasted = e.clipboardData.getData("text");
            if (pasted) {
              e.preventDefault();
              applyLink(pasted);
            }
          }}
          placeholder="https://maps.app.goo.gl/… or -25.7479, 28.2293"
          className="w-full rounded-xl border border-line bg-[var(--surface)] px-3.5 py-2.5 text-sm text-paper placeholder:text-muted focus:border-gold focus:outline-none"
        />
      </label>

      {message && (
        <p role={message.tone === "error" ? "alert" : "status"} className={`text-xs ${message.tone === "error" ? "text-red-500" : "text-muted"}`}>
          {message.text}
        </p>
      )}

      {(hasPoint || hasLink) && (
        <div className="flex flex-wrap items-center gap-2" data-testid="location-pin-chip">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#C5A880]/60 bg-[#C5A880]/10 px-3 py-1 text-xs font-semibold text-paper">
            <MapPin className="size-3.5 text-[var(--gold-text)]" aria-hidden="true" />
            {hasPoint ? `Pin set · ${value.latitude!.toFixed(5)}, ${value.longitude!.toFixed(5)}` : "Google Maps link saved"}
          </span>
          {preview && (
            <a
              href={preview}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-9 items-center gap-1 text-xs font-semibold text-[var(--gold-text)] underline"
            >
              Preview in Google Maps
              <ExternalLink className="size-3" aria-hidden="true" />
            </a>
          )}
          <button
            type="button"
            onClick={clear}
            className="inline-flex min-h-9 items-center gap-1 rounded-full border border-line px-3 text-xs font-semibold text-muted hover:text-paper"
          >
            <X className="size-3" aria-hidden="true" />
            Clear
          </button>
        </div>
      )}
    </div>
  );
}
