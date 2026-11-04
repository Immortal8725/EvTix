"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api, when } from "@/lib/api";
import type { MyShuttle } from "@/lib/transport";
import { RideLinks } from "@/components/ride-links";

/** Transport block on the ticket: shuttle seat, ride links and lift sharing. */
export function TicketTransport({ ticketId, eventId }: { ticketId: string; eventId: string }) {
  const [s, setS] = useState<MyShuttle>(null);
  useEffect(() => {
    api<{ shuttle?: MyShuttle }>(`/api/v1/tickets/${ticketId}/shuttle`).then((r) => setS(r.shuttle ?? null)).catch(() => undefined);
  }, [ticketId]);
  return (
    <div className="card space-y-3 p-4 text-sm" data-testid="ticket-transport">
      {s && (
        <div>
          <p className="font-semibold text-gold">Shuttle · {s.seats} {s.seats === 1 ? "seat" : "seats"}</p>
          <p>{s.pickupPoint} · leaves {when(s.departAt)}</p>
          {s.returnAt && <p className="text-xs opacity-75">Back at {when(s.returnAt)}</p>}
          {s.boardedAt && <p className="text-xs text-moss">Boarded</p>}
        </div>
      )}
      <RideLinks eventId={eventId} />
      <RideLinks eventId={eventId} home />
      <Link className="block text-gold underline" href={`/lifts/${eventId}`}>Share a lift with other ticket holders</Link>
    </div>
  );
}
