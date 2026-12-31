"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { BellRing } from "lucide-react";
import { getToken } from "@/lib/api";
import {
  currentBrowserSubscription,
  disablePush,
  enablePush,
  fetchPushConfig,
  pushStatusMessage,
  pushSupport,
  type PushSupport,
} from "@/lib/web-push";

/** Compact "Push & WhatsApp Alerts" card for notification settings. */
export function PushAlertsCard({ compact = false }: { compact?: boolean }) {
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [support, setSupport] = useState<PushSupport>("unsupported");
  const [configured, setConfigured] = useState(false);
  const [publicKey, setPublicKey] = useState<string | null>(null);
  const [enabled, setEnabled] = useState(false);
  const [permission, setPermission] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let alive = true;
    const authed = !!getToken();
    setSignedIn(authed);
    setSupport(pushSupport());
    setPermission(typeof Notification !== "undefined" ? Notification.permission : null);
    (async () => {
      if (authed) {
        const cfg = await fetchPushConfig();
        if (!alive) return;
        setConfigured(cfg.configured);
        setPublicKey(cfg.publicKey);
      }
      const sub = await currentBrowserSubscription();
      if (!alive) return;
      setEnabled(!!sub);
      setReady(true);
    })();
    return () => {
      alive = false;
    };
  }, []);

  const canToggle = !!signedIn && support === "supported" && configured && permission !== "denied" && ready;

  async function toggle() {
    setError("");
    setBusy(true);
    try {
      if (enabled) {
        await disablePush();
        setEnabled(false);
      } else if (publicKey) {
        await enablePush(publicKey);
        setEnabled(true);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update browser push.");
    } finally {
      setPermission(typeof Notification !== "undefined" ? Notification.permission : null);
      setBusy(false);
    }
  }

  const message =
    signedIn === null
      ? "Checking alert settings…"
      : pushStatusMessage({ signedIn, support, configured, enabled, permission });

  return (
    <section
      aria-labelledby="push-alerts-title"
      className={`rounded-2xl border border-line bg-card ${compact ? "mx-4 mt-3 p-3" : "p-4"}`}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-start gap-2.5">
          <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-gold/15 text-[var(--gold-text)]" aria-hidden="true">
            <BellRing className="size-4" />
          </span>
          <div className="min-w-0">
            <h2 id="push-alerts-title" className="text-sm font-bold text-paper">
              Push &amp; WhatsApp Alerts
            </h2>
            <p className="mt-0.5 text-xs text-muted" role="status">
              {message}
            </p>
          </div>
        </div>
        {signedIn === false ? (
          <Link
            href="/login?next=/account/notifications"
            className="inline-flex min-h-9 shrink-0 items-center rounded-full border border-line px-3 text-xs font-semibold text-paper hover:border-gold"
          >
            Sign in
          </Link>
        ) : (
          <button
            type="button"
            role="switch"
            aria-checked={enabled}
            aria-label="Browser push notifications"
            disabled={!canToggle || busy}
            onClick={toggle}
            className={
              "relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors disabled:cursor-not-allowed disabled:opacity-50 " +
              (enabled ? "border-gold bg-gold" : "border-line bg-[var(--surface)]")
            }
          >
            <span
              className={
                "inline-block size-5 rounded-full transition-transform " +
                (enabled ? "translate-x-6 bg-ink" : "translate-x-1 bg-muted")
              }
            />
          </button>
        )}
      </div>
      {error && <p className="mt-2 text-xs font-medium text-[var(--danger)]">{error}</p>}
    </section>
  );
}
