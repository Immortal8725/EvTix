"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import type { EventTransport } from "@/lib/transport";

/** Uber and Bolt links. Bolt can't take an address in its link, so we copy it for the buyer. */
export function RideLinks({ eventId, home = false }: { eventId: string; home?: boolean }) {
  const [t, setT] = useState<EventTransport | null>(null);
  useEffect(() => {
    api<EventTransport>(`/api/v1/events/${eventId}/transport`).then(setT).catch(() => setT(null));
  }, [eventId]);
  if (!t) return null;
  const copy = () => navigator.clipboard?.writeText(t.rides.address).then(() => toast.success("Venue address copied for Bolt"), () => undefined);
  return (
    <div className="flex flex-wrap items-center justify-center gap-3 text-sm" data-testid="ride-links">
      <a className="rounded-full border border-line px-3 py-1" href={home ? t.rides.uberHome : t.rides.uberThere} target="_blank" rel="noreferrer">
        {home ? "Uber home" : "Uber there"}
      </a>
      <a className="rounded-full border border-line px-3 py-1" href={t.rides.bolt} target="_blank" rel="noreferrer" onClick={copy}>
        Bolt {home ? "home" : "there"}
      </a>
    </div>
  );
}
