"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { toast } from "sonner";
import { api, getToken } from "@/lib/api";
import { STORE_LAST, STORE_ON, coarsen, outcomeText, readLast, shouldReport, type PositionResult } from "@/lib/nearby-alerts";

/**
 * On a visit, if you switched on nearby alerts, compare your rough area with the last one and tell the server when it
 * moved. It never asks for location here: it only reads it when the browser already has your permission.
 */
export function AreaCheck() {
  const router = useRouter();
  useEffect(() => {
    if (!getToken() || localStorage.getItem(STORE_ON) !== "1" || !navigator.geolocation) return;
    let cancelled = false;
    (async () => {
      try {
        const perm = await navigator.permissions?.query({ name: "geolocation" as PermissionName });
        if (!perm || perm.state !== "granted") return;
        const pos = await new Promise<GeolocationPosition | null>((resolve) =>
          navigator.geolocation.getCurrentPosition(resolve, () => resolve(null), { timeout: 8000, maximumAge: 600000, enableHighAccuracy: false }),
        );
        if (!pos || cancelled) return;
        const cell = coarsen(pos.coords.latitude, pos.coords.longitude);
        if (!shouldReport(readLast(localStorage.getItem(STORE_LAST)), cell)) return;
        const r = await api<PositionResult>("/api/v1/me/nearby-alerts/position", { method: "POST", body: JSON.stringify(cell) });
        if (!r.enabled) {
          localStorage.removeItem(STORE_ON);
          localStorage.removeItem(STORE_LAST);
          return;
        }
        localStorage.setItem(STORE_LAST, JSON.stringify({ ...cell, at: Date.now() }));
        const t = outcomeText(r);
        if (t && r.digest?.sent) toast.success(t, { action: { label: "Open", onClick: () => router.push("/account/notifications") } });
      } catch {
        // Best effort only.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [router]);
  return null;
}
