"use client";

import Link from "next/link";
import { PushAlertsCard } from "@/components/push-alerts-card";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Badge, Button } from "@/components/ui";
import { api, getToken, when } from "@/lib/api";
import {
  CATEGORY_CHOICES,
  RADIUS_CHOICES,
  STORE_LAST,
  STORE_ON,
  coarsen,
  outcomeText,
  toggleCategory,
  type NearbySettings,
  type PositionResult,
} from "@/lib/nearby-alerts";

function position(): Promise<GeolocationPosition | null> {
  return new Promise((resolve) =>
    navigator.geolocation
      ? navigator.geolocation.getCurrentPosition(resolve, () => resolve(null), { timeout: 8000, enableHighAccuracy: false, maximumAge: 600000 })
      : resolve(null),
  );
}

export default function NearbyAlertsPage() {
  const [s, setS] = useState<NearbySettings | null>(null);
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const signedIn = !!getToken();
    setAuthed(signedIn);
    if (!signedIn) return;
    api<NearbySettings>("/api/v1/me/nearby-alerts")
      .then((r) => {
        setS(r);
        if (!r.enabled) localStorage.removeItem(STORE_ON);
      })
      .catch((e) => toast.error((e as Error).message));
  }, []);

  async function save(next: Partial<NearbySettings>) {
    if (!s) return;
    setBusy(true);
    try {
      const body = { enabled: next.enabled ?? s.enabled, radiusKm: next.radiusKm ?? s.radiusKm, categories: next.categories ?? s.categories };
      const r = await api<NearbySettings>("/api/v1/me/nearby-alerts", { method: "PUT", body: JSON.stringify(body) });
      setS(r);
      if (r.enabled) {
        localStorage.setItem(STORE_ON, "1");
        if (!s.enabled) await firstArea();
      } else {
        localStorage.removeItem(STORE_ON);
        localStorage.removeItem(STORE_LAST);
        toast.success("Nearby alerts are off. Your area was deleted.");
      }
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  /** Asked only here, after the person ticks Yes. */
  async function firstArea() {
    const pos = await position();
    if (!pos) {
      toast.message("Location wasn't shared. We'll use your saved city until you allow it.");
      return;
    }
    const cell = coarsen(pos.coords.latitude, pos.coords.longitude);
    const r = await api<PositionResult>("/api/v1/me/nearby-alerts/position", { method: "POST", body: JSON.stringify(cell) });
    localStorage.setItem(STORE_LAST, JSON.stringify({ ...cell, at: Date.now() }));
    const t = outcomeText(r);
    if (t) toast.success(t);
    setS(await api<NearbySettings>("/api/v1/me/nearby-alerts"));
  }

  async function deleteAll() {
    setBusy(true);
    try {
      await api("/api/v1/me/nearby-alerts", { method: "DELETE" });
      localStorage.removeItem(STORE_ON);
      localStorage.removeItem(STORE_LAST);
      setS(await api<NearbySettings>("/api/v1/me/nearby-alerts"));
      toast.success("Deleted. We hold no area or nearby-alert history for you now.");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (authed === false) {
    return (
      <div className="mx-auto max-w-lg space-y-4">
        <h1 className="font-display text-4xl">Nearby alerts</h1>
        <p>
          <Link href="/login" className="font-semibold text-gold underline">Sign in</Link> to choose nearby alerts.
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-lg space-y-5">
      <p className="text-xs uppercase tracking-[0.2em] text-muted">Messages</p>
      <h1 className="font-display text-4xl">Nearby alerts</h1>
      <p className="text-paper/80">
        When you travel to a new town, get one message about upcoming events there from organisers, artists, venues and societies you
        follow, and categories you like.
      </p>

      <PushAlertsCard />

      {s === null ? (
        <p>Loading…</p>
      ) : (
        <>
          <section aria-labelledby="toggle" className="card space-y-4 p-5" data-testid="nearby-toggle-card">
            <div className="flex items-center justify-between gap-4">
              <h2 id="toggle" className="font-display text-2xl">Tell me when I&apos;m somewhere new</h2>
              <button
                type="button"
                role="switch"
                aria-checked={s.enabled}
                aria-label="Nearby alerts"
                disabled={busy}
                onClick={() => save({ enabled: !s.enabled })}
                className={`relative h-8 w-14 shrink-0 rounded-full border transition ${s.enabled ? "border-action bg-action" : "border-line bg-surface"}`}
              >
                <span className={`absolute top-1 h-6 w-6 rounded-full transition ${s.enabled ? "left-7 bg-ink" : "left-1 bg-muted"}`} />
              </button>
            </div>
            <p className="text-sm">
              Now: {s.enabled ? <Badge>On</Badge> : <Badge tone="mute">Off</Badge>}
              {s.enabled && s.consentAt ? <span className="ml-2 text-muted">since {when(s.consentAt)}</span> : null}
            </p>
            <div className="rounded-2xl border border-line bg-surface/60 p-4 text-sm text-paper/85">
              <p className="font-semibold">What we keep (POPIA)</p>
              <p className="mt-1">{s.consentText}</p>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-paper/75">
                <li>Off unless you switch it on. Your phone asks before sharing location.</li>
                <li>Your browser rounds your position to a 5 km square before it is sent.</li>
                <li>Only for event alerts. Never sold, never shown to organisers.</li>
              </ul>
            </div>
            {s.area ? (
              <p className="text-sm">
                Your area: <strong>near {s.area.label}</strong>
                {s.area.changedAt ? <span className="text-muted"> · updated {when(s.area.changedAt)}</span> : null}
              </p>
            ) : s.enabled ? (
              <p className="text-sm text-muted">No area yet. Allow location, or open the app, to set it.</p>
            ) : null}
          </section>

          <section aria-labelledby="radius" className={`card space-y-3 p-5 ${s.enabled ? "" : "opacity-60"}`}>
            <h2 id="radius" className="font-display text-2xl">How far</h2>
            <div className="flex flex-wrap gap-2">
              {RADIUS_CHOICES.map((km) => (
                <button
                  key={km}
                  type="button"
                  disabled={!s.enabled || busy}
                  aria-pressed={s.radiusKm === km}
                  onClick={() => save({ radiusKm: km })}
                  className={`rounded-full border px-4 py-1.5 text-sm ${s.radiusKm === km ? "border-gold bg-gold text-ink" : "border-line text-paper"}`}
                >
                  {km} km
                </button>
              ))}
            </div>
          </section>

          <section aria-labelledby="cats" className={`card space-y-3 p-5 ${s.enabled ? "" : "opacity-60"}`}>
            <h2 id="cats" className="font-display text-2xl">Also tell me about</h2>
            <p className="text-sm text-muted">
              Organisers, artists, venues and societies you <Link href="/following" className="text-gold underline">follow</Link> always count.
              Tick categories to add more.
            </p>
            <div className="flex flex-wrap gap-2">
              {CATEGORY_CHOICES.map((c) => {
                const on = s.categories.includes(c.id);
                return (
                  <button
                    key={c.id}
                    type="button"
                    disabled={!s.enabled || busy}
                    aria-pressed={on}
                    onClick={() => save({ categories: toggleCategory(s.categories, c.id) })}
                    className={`rounded-full border px-4 py-1.5 text-sm ${on ? "border-gold bg-gold/20 text-gold" : "border-line text-paper"}`}
                  >
                    {c.label}
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-muted">
              At most {s.limits?.perAreaChange ?? 1} message per new area and {s.limits?.perDay ?? 3} a day, never the same event twice.
              {s.pushReady ? " You'll also get a push on devices that allow it." : " Messages land in your Azantix inbox."}
            </p>
          </section>

          <div className="flex flex-wrap gap-3">
            <Link href="/account/notifications" className="rounded-full border border-line px-5 py-2.5 text-sm font-semibold hover:border-gold">
              Open my inbox
            </Link>
            <Button variant="ghost" disabled={busy} onClick={deleteAll}>
              Delete my area and alert history
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
