"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { api, getToken, safeNext } from "@/lib/api";
import { Button } from "@/components/ui";
import { AlertSettings, followersLabel, ProfileKind } from "@/lib/profiles";

export function FollowButton({
  kind,
  id,
  name,
  count,
  following,
  returnPath,
}: {
  kind: ProfileKind;
  id: string;
  name: string;
  count: number;
  following?: boolean;
  returnPath: string;
}) {
  const router = useRouter();
  const [on, setOn] = useState(!!following);
  const [n, setN] = useState(count);
  const [open, setOpen] = useState(false);
  const [s, setS] = useState<AlertSettings | null>(null);
  const [busy, setBusy] = useState(false);

  async function toggle() {
    if (!getToken()) {
      router.push(`/login?next=${encodeURIComponent(safeNext(returnPath))}&reason=follow`);
      return;
    }
    setBusy(true);
    try {
      const res = await api<{ following: boolean; followerCount: number }>(`/api/v1/profiles/${kind}/${id}/follow`, {
        method: on ? "DELETE" : "POST",
      });
      setOn(res.following);
      setN(res.followerCount);
      if (!res.following) setOpen(false);
      else toast.success(`You'll hear when ${name} announces an event`);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function openSettings() {
    setOpen(!open);
    if (!s) {
      try {
        setS(await api<AlertSettings>(`/api/v1/following/${kind}/${id}/alerts`));
      } catch (err) {
        toast.error((err as Error).message);
      }
    }
  }

  async function save(next: AlertSettings) {
    let body = next;
    if (next.nearOnly && (next.lat == null || next.lng == null)) {
      const pos = await new Promise<GeolocationPosition | null>((resolve) =>
        navigator.geolocation ? navigator.geolocation.getCurrentPosition(resolve, () => resolve(null), { timeout: 8000 }) : resolve(null),
      );
      if (!pos) {
        toast.error("Allow location to use 'only near me'");
        return;
      }
      body = { ...next, lat: pos.coords.latitude, lng: pos.coords.longitude };
    }
    try {
      setS(await api<AlertSettings>(`/api/v1/following/${kind}/${id}/alerts`, { method: "PUT", body: JSON.stringify(body) }));
      toast.success("Alert settings saved");
    } catch (err) {
      toast.error((err as Error).message);
    }
  }

  const row = (key: keyof AlertSettings, label: string, hint?: string) =>
    s && (
      <label className="flex items-start gap-2 py-1">
        <input type="checkbox" className="mt-1" checked={!!s[key]} onChange={(e) => save({ ...s, [key]: e.target.checked })} />
        <span>
          {label}
          {hint && <span className="block text-xs text-muted">{hint}</span>}
        </span>
      </label>
    );

  return (
    <div className="text-sm">
      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={toggle} disabled={busy} variant={on ? "ghost" : undefined} aria-pressed={on}>
          {on ? "Following" : "Follow"}
        </Button>
        <span className="text-muted" data-testid="follower-count">{followersLabel(n)}</span>
        {on && (
          <button type="button" className="text-gold underline" onClick={openSettings} aria-expanded={open}>
            Alerts
          </button>
        )}
      </div>
      {open && s && (
        <div className="mt-3 max-w-sm rounded-2xl border border-line bg-card p-4">
          <p className="mb-2 text-xs text-muted">New events, on-sale, last tickets, a reminder the day before, and new videos (at most one a day).</p>
          {row("inapp", "In the app")}
          {row("email", "Email")}
          {row("whatsapp", "WhatsApp", "Only if you opted in to WhatsApp in your account (POPIA).")}
          {row("sms", "SMS", "Only with your consent. Standard rates may apply.")}
          {row("nearOnly", "Only events near me", s.nearOnly ? `Within ${s.radiusKm ?? 25} km of where you saved this` : undefined)}
          {s.nearOnly && (
            <select
              className="mt-1 rounded-lg border border-line bg-transparent px-2 py-1"
              value={s.radiusKm ?? 25}
              onChange={(e) => save({ ...s, radiusKm: Number(e.target.value) })}
              aria-label="Distance"
            >
              {[5, 10, 25, 50, 100].map((k) => (
                <option key={k} value={k}>
                  {k} km
                </option>
              ))}
            </select>
          )}
        </div>
      )}
    </div>
  );
}
