"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api, when, zar } from "@/lib/api";
import { seatsLeftText, type EventTransport, type MyShuttle } from "@/lib/transport";

/** Optional organiser shuttle seat at checkout, added to the held order like refund cover. */
export function ShuttleAddon({ orderId, eventId, onChange }: { orderId: string; eventId: string; onChange: () => void }) {
  const [t, setT] = useState<EventTransport | null>(null);
  const [mine, setMine] = useState<MyShuttle>(null);
  const [seats, setSeats] = useState(1);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api<EventTransport>(`/api/v1/events/${eventId}/transport`).then(setT).catch(() => setT(null));
    api<{ shuttle: MyShuttle }>(`/api/v1/orders/${orderId}/shuttle`).then((r) => setMine(r.shuttle)).catch(() => undefined);
  }, [eventId, orderId]);
  if (!t || !t.shuttles.length) return null;

  async function choose(routeId: string | null) {
    setBusy(true);
    try {
      await api(`/api/v1/orders/${orderId}/shuttle`, { method: "PUT", body: JSON.stringify({ routeId, seats }) });
      const r = await api<{ shuttle: MyShuttle }>(`/api/v1/orders/${orderId}/shuttle`);
      setMine(r.shuttle);
      onChange();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2 rounded-xl border border-line p-3 text-sm" data-testid="shuttle-addon">
      <div className="flex items-center justify-between">
        <span className="font-semibold">Organiser shuttle</span>
        <label className="text-xs">
          Seats{" "}
          <select className="rounded bg-ink px-1" value={seats} onChange={(e) => setSeats(Number(e.target.value))} disabled={busy}>
            {[1, 2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
      </div>
      {t.shuttles.map((s) => {
        const picked = mine?.pickupPoint === s.pickupPoint && mine?.departAt === s.departAt;
        return (
          <label key={s.id} className="flex items-start gap-2">
            <input type="radio" name="shuttle" className="mt-1 accent-gold" checked={picked} disabled={busy || (s.seatsLeft < seats && !picked)}
              onChange={() => choose(s.id)} />
            <span>
              {s.pickupPoint} · {when(s.departAt)} · {zar(s.price)} a seat
              <span className="block text-xs opacity-75">{seatsLeftText(s.seatsLeft)}{s.returnAt ? ` · back at ${when(s.returnAt)}` : ""}</span>
            </span>
          </label>
        );
      })}
      {mine && (
        <button type="button" className="text-xs text-gold underline" disabled={busy} onClick={() => choose(null)}>
          Remove shuttle seat
        </button>
      )}
    </div>
  );
}
