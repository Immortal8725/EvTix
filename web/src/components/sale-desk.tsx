"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ensureDeviceToken, api, getToken, money, safeNext, when } from "@/lib/api";
import type { Event } from "@/lib/server";
import { TicketPicker } from "@/components/ticket-picker";
import { Button } from "@/components/ui";
import { turnstileToken, waitText } from "@/lib/waiting-room";

type QueueState = {
  enabled: boolean;
  startsAt?: string;
  batchSize?: number;
  position?: number;
  ahead?: number;
  status?: string;
  admitted?: boolean;
  joined?: boolean;
  bigOnsale?: boolean;
  onsaleAt?: string;
  etaSeconds?: number;
  early?: boolean;
  waiting?: number;
  admitPerMinute?: number;
};

type SeatCell = { id: string; number: number; status: string };
type SeatMap = {
  seated: boolean;
  sections: {
    id: string;
    name: string;
    price: number;
    colour: string;
    rows: { label: string; seats: SeatCell[] }[];
  }[];
};

export function SaleDesk({ event, embedded = false }: { event: Event; embedded?: boolean }) {
  const router = useRouter();
  const [queue, setQueue] = useState<QueueState | null>(null);
  const [map, setMap] = useState<SeatMap | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<SeatMap>(`/api/v1/events/${event.id}/seats`)
      .then(setMap)
      .catch(() => setMap({ seated: false, sections: [] }));
  }, [event.id]);

  useEffect(() => {
    if (!event.queueEnabled && !event.bigOnsale) return;
    let stop = false;
    const load = () =>
      api<QueueState>(`/api/v1/events/${event.id}/queue`)
        .then((q) => {
          if (!stop) setQueue(q);
        })
        .catch(() => undefined);
    load();
    const timer = setInterval(load, 3000);
    return () => {
      stop = true;
      clearInterval(timer);
    };
  }, [event.id, event.queueEnabled, event.bigOnsale]);

  // The page itself is cached at the edge, so trust the live queue state over the cached event.
  const roomOn = queue ? queue.enabled : !!event.queueEnabled;
  const waiting = roomOn && !queue?.admitted;
  const batch = queue?.batchSize || event.queueBatchSize || 25;
  const gaTypes = event.ticketTypes.filter((t) => t.description !== "seated-section");

  function go(path: string) {
    if (embedded && typeof window !== "undefined") {
      window.top?.location.assign(path);
      return;
    }
    router.push(path);
  }

  async function join() {
    if (!getToken()) {
      go(`/login?next=${encodeURIComponent(safeNext(`/events/${event.slug}`))}`);
      return;
    }
    try {
      await ensureDeviceToken();
      const headers: Record<string, string> = {};
      const human = await turnstileToken();
      if (human) headers["X-Turnstile-Token"] = human;
      setQueue(await api<QueueState>(`/api/v1/events/${event.id}/queue/join`, { method: "POST", headers }));
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  async function holdSeats() {
    if (!getToken()) {
      go(`/login?next=${encodeURIComponent(safeNext(`/events/${event.slug}`))}`);
      return;
    }
    if (!picked.length) {
      toast.error("Choose a seat");
      return;
    }
    setBusy(true);
    try {
      const order = await api<{ id: string }>(`/api/v1/events/${event.id}/seats/hold`, {
        method: "POST",
        body: JSON.stringify({ seatIds: picked }),
      });
      go(`/checkout/${order.id}`);
    } catch (e) {
      toast.error((e as Error).message);
      api<SeatMap>(`/api/v1/events/${event.id}/seats`).then(setMap).catch(() => undefined);
    } finally {
      setBusy(false);
    }
  }

  function toggle(id: string, status: string) {
    if (status !== "available") return;
    setPicked((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
  }

  return (
    <div className="space-y-4">
      {event.bigOnsale && !roomOn && event.onsaleAt && (
        <div className="card space-y-2 p-5" role="status">
          <p className="text-xs uppercase tracking-[0.2em] text-gold">Big on-sale</p>
          <h2 className="font-display text-3xl">Tickets release {when(event.onsaleAt)}</h2>
          <p className="text-sm text-paper/70">
            The waiting room opens {event.roomOpensAt ? when(event.roomOpensAt) : "shortly before"}. Everyone who joins before the
            release gets a random, fair place in line, so there is no need to refresh.
          </p>
        </div>
      )}
      {roomOn && (
        <div className="card space-y-3 p-5" aria-live="polite">
          <p className="text-xs uppercase tracking-[0.2em] text-gold">{queue?.bigOnsale ? "Waiting room" : "Drop queue"}</p>
          <h2 className="font-display text-3xl">{queue?.admitted ? "You're in" : "Wait for your turn"}</h2>
          <p className="text-sm text-paper/70">
            {queue?.bigOnsale
              ? `About ${queue.admitPerMinute} people are let in each minute${queue.onsaleAt ? ` from ${when(queue.onsaleAt)}` : ""}.`
              : `${batch} ${batch === 1 ? "person" : "people"} at a time${event.queueStartsAt ? ` from ${when(event.queueStartsAt)}` : ""}.`}{" "}
            Checkout opens when it is your turn. Keep this page open.
          </p>
          {queue?.admitted ? (
            <p className="text-sm text-success">Your turn. Choose your tickets now; your place is held for a few minutes.</p>
          ) : queue?.joined ? (
            <div className="space-y-1">
              <p className="font-display text-4xl">#{queue.position?.toLocaleString("en-ZA")}</p>
              <p className="text-sm text-paper/80">{waitText(queue.ahead || 0, queue.etaSeconds || 0, !!queue.early)}</p>
            </div>
          ) : (
            <>
              <div id="turnstile" />
              <Button onClick={join}>Join the waiting room</Button>
              {!!queue?.waiting && <p className="text-sm text-paper/70">{queue.waiting.toLocaleString("en-ZA")} people waiting</p>}
            </>
          )}
        </div>
      )}
      {event.sealHoursBefore != null && (
        <p className="text-sm text-paper/70">
          Ticket QR codes stay sealed until {event.sealHoursBefore} hours before doors. The gate rejects them before then.
        </p>
      )}
      {waiting ? null : map?.seated ? (
        <div className="card space-y-4 p-5">
          <h2 className="font-display text-2xl">Choose seats</h2>
          {map.sections.map((section) => (
            <div key={section.id} className="space-y-2">
              <div className="flex items-baseline justify-between">
                <p className="font-semibold">{section.name}</p>
                <p className="text-gold">{money(section.price, event.currency || "ZAR")}</p>
              </div>
              {section.rows.map((row) => (
                <div key={row.label} className="flex flex-wrap items-center gap-1.5">
                  <span className="w-6 text-xs text-paper/70">{row.label}</span>
                  {row.seats.map((seat) => {
                    const selected = picked.includes(seat.id);
                    const taken = seat.status !== "available";
                    return (
                      <button
                        key={seat.id}
                        type="button"
                        disabled={taken}
                        onClick={() => toggle(seat.id, seat.status)}
                        className="h-8 w-8 rounded-md text-xs font-semibold"
                        style={{
                          background: selected ? "#e4b93b" : taken ? "#1c1612" : "transparent",
                          color: selected ? "#0c0906" : taken ? "#e4d8c4" : "#f6efe3",
                          border: `1px solid ${selected ? "#e4b93b" : taken ? "#d85a2a" : section.colour || "#e4b93b"}`,
                          textDecoration: taken ? "line-through" : "none",
                        }}
                        aria-label={`${section.name} ${row.label}${seat.number} ${seat.status}`}
                        title={taken ? `${row.label}${seat.number} is ${seat.status} and cannot be sold again` : `${row.label}${seat.number}`}
                      >
                        {seat.number}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          ))}
          <p className="text-sm text-paper/75">Gold is your hold. Struck seats are already held or sold and cannot be taken again.</p>
          <Button className="w-full" disabled={busy} onClick={holdSeats}>
            Hold {picked.length || ""} {picked.length === 1 ? "seat" : "seats"} · 10 min
          </Button>
        </div>
      ) : (
        <TicketPicker event={{ ...event, ticketTypes: gaTypes.length ? gaTypes : event.ticketTypes }} embedded={embedded} />
      )}
    </div>
  );
}
