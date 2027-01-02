"use client";

import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { createPortal } from "react-dom";
import { MapPin, X } from "lucide-react";
import { readStoredLocation, saveStoredLocation, type ExploreLocation } from "@/lib/explore-interest";
import {
  LOCATION_DENIED_KEY,
  WELCOME_DISMISSED_KEY,
  cleanPlaceName,
  shouldAutoUseGps,
  welcomeFor,
  withPlaceName,
} from "@/lib/welcome-place";

const DENIED_EVENT = "azantix:location-denied";
const pendingLookups = new Map<string, Promise<string | null>>();
let deniedThisVisit = false;

function readFlag(kind: "local" | "session", key: string): boolean {
  try {
    return (kind === "local" ? localStorage : sessionStorage).getItem(key) === "1";
  } catch {
    return false;
  }
}

function writeFlag(kind: "local" | "session", key: string, on: boolean) {
  try {
    const s = kind === "local" ? localStorage : sessionStorage;
    if (on) s.setItem(key, "1");
    else s.removeItem(key);
  } catch {
    /* storage unavailable */
  }
}

export function rememberLocationDenied() {
  deniedThisVisit = true;
  writeFlag("local", LOCATION_DENIED_KEY, true);
  if (typeof window !== "undefined") window.dispatchEvent(new Event(DENIED_EVENT));
}

export function rememberLocationGranted() {
  deniedThisVisit = false;
  writeFlag("local", LOCATION_DENIED_KEY, false);
  if (typeof window !== "undefined") window.dispatchEvent(new Event(DENIED_EVENT));
}

/** Read GPS on load only when permission was already granted. Never opens a permission prompt. */
export function useGrantedGpsOnLoad(detectSilent: () => void) {
  const latest = useRef(detectSilent);
  useEffect(() => {
    latest.current = detectSilent;
  });
  useEffect(() => {
    let live = true;
    const saved = readStoredLocation();
    if (!shouldAutoUseGps(saved)) return;
    if (typeof navigator === "undefined" || !navigator.permissions?.query || !navigator.geolocation) return;
    const before = JSON.stringify(saved);
    navigator.permissions
      .query({ name: "geolocation" as PermissionName })
      .then((p) => {
        if (!live || p.state !== "granted") return;
        if (JSON.stringify(readStoredLocation()) !== before) return;
        latest.current();
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
}

function lookupPlace(lat: number, lng: number): Promise<string | null> {
  const key = lat.toFixed(2) + "," + lng.toFixed(2);
  const existing = pendingLookups.get(key);
  if (existing) return existing;
  const job = fetch("/api/welcome-place", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ lat, lng }),
    cache: "no-store",
  })
    .then((res) => (res.ok ? res.json() : null))
    .then((data: { place?: unknown } | null) => cleanPlaceName(data?.place))
    .catch(() => null)
    .finally(() => {
      pendingLookups.delete(key);
    });
  pendingLookups.set(key, job);
  return job;
}

export function useWelcomePlace(location: ExploreLocation, setLocation: Dispatch<SetStateAction<ExploreLocation>>) {
  const [ready, setReady] = useState(false);
  const [denied, setDenied] = useState(false);
  const [failedKey, setFailedKey] = useState("");

  useEffect(() => {
    let live = true;
    const sync = () => {
      if (live) setDenied(deniedThisVisit || readFlag("local", LOCATION_DENIED_KEY));
    };
    sync();
    setReady(true);
    window.addEventListener(DENIED_EVENT, sync);
    let permission: PermissionStatus | null = null;
    const onChange = () => {
      if (!live || !permission) return;
      if (permission.state === "denied") {
        rememberLocationDenied();
      } else if (permission.state === "granted") {
        if (deniedThisVisit || readFlag("local", LOCATION_DENIED_KEY)) rememberLocationGranted();
      }
    };
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setDenied(true);
    } else if (navigator.permissions?.query) {
      navigator.permissions
        .query({ name: "geolocation" as PermissionName })
        .then((p) => {
          if (!live) return;
          permission = p;
          onChange();
          p.addEventListener?.("change", onChange);
        })
        .catch(() => {});
    }
    return () => {
      live = false;
      window.removeEventListener(DENIED_EVENT, sync);
      permission?.removeEventListener?.("change", onChange);
    };
  }, []);

  const lat = location.mode === "near" ? location.lat : null;
  const lng = location.mode === "near" ? location.lng : null;
  const cached = location.mode === "near" ? location.placeName : undefined;

  useEffect(() => {
    if (lat == null || lng == null || cached) return;
    let live = true;
    const key = lat.toFixed(2) + "," + lng.toFixed(2);
    void lookupPlace(lat, lng).then((name) => {
      if (!name) {
        if (live) setFailedKey(key);
        return;
      }
      const point = { lat, lng };
      const stored = readStoredLocation();
      if (stored?.mode === "near" && stored.lat === lat && stored.lng === lng) {
        saveStoredLocation(withPlaceName(stored, point, name));
      }
      if (live) setLocation((current) => withPlaceName(current, point, name));
    });
    return () => {
      live = false;
    };
  }, [lat, lng, cached, setLocation]);

  const key = lat != null && lng != null ? lat.toFixed(2) + "," + lng.toFixed(2) : "";
  return {
    ready,
    welcome: ready ? welcomeFor(location, { denied, pending: failedKey !== key }) : null,
  };
}

export function WelcomePlaceBanner({
  welcome,
  locating,
  onUseGps,
  topOfHome = false,
  className = "",
}: {
  welcome: ReturnType<typeof welcomeFor>;
  locating: boolean;
  onUseGps: () => void;
  topOfHome?: boolean;
  className?: string;
}) {
  const [dismissed, setDismissed] = useState(false);
  const [target, setTarget] = useState<HTMLElement | null>(null);

  useEffect(() => {
    setDismissed(readFlag("session", WELCOME_DISMISSED_KEY));
    if (topOfHome) setTarget(document.getElementById("home-welcome-slot"));
  }, [topOfHome]);

  if (!welcome || dismissed) return null;
  const banner = (
    <section
      aria-label="Welcome"
      data-testid="welcome-place"
      className={"flex items-start gap-3 rounded-xl border border-line bg-[var(--card-bg)] py-2.5 pl-3.5 pr-1 text-paper " + className}
    >
      <span className="mt-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-full border border-gold/60 text-[var(--gold-text)]" aria-hidden="true">
        <MapPin className="size-4" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="break-words font-display text-lg leading-tight text-paper" aria-live="polite">{welcome.title}</p>
        <p className="mt-0.5 text-xs text-muted">
          Here&apos;s what&apos;s happening near you
          {welcome.offerGps && (
            <>
              {" "}
              <button
                type="button"
                onClick={onUseGps}
                disabled={locating}
                className="inline min-h-7 text-left text-xs text-paper underline underline-offset-2 focus-visible:outline focus-visible:outline-2 disabled:opacity-70"
              >
                {locating ? "Finding your location…" : "Not here? Use my exact location"}
              </button>
            </>
          )}
        </p>
      </div>
      <button
        type="button"
        aria-label="Dismiss welcome message"
        onClick={() => {
          writeFlag("session", WELCOME_DISMISSED_KEY, true);
          setDismissed(true);
        }}
        className="inline-flex size-9 shrink-0 items-center justify-center rounded-full text-muted hover:text-paper focus-visible:outline focus-visible:outline-2"
      >
        <X className="size-4" aria-hidden="true" />
      </button>
    </section>
  );
  if (topOfHome) return target ? createPortal(<div className="mx-auto w-full max-w-xl px-4 pt-3">{banner}</div>, target) : null;
  return banner;
}
