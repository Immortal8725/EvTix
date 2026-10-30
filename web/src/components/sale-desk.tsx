"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ensureDeviceToken, api, getToken, money, safeNext, when } from "@/lib/api";
import type { Event } from "@/lib/server";
import { TicketPicker } from "@/components/ticket-picker";
import { Button } from "@/components/ui";
import { seatLabel, withAisles } from "@/lib/seat-plan";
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
    layout?: { x?: number; y?: number; aisles?: number[]; kind?: string };
  }[];
  stage?: { label?: string };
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
          {map.stage?.label && (
            <div className="mx-auto w-2/3 rounded-b-[40%] bg-gold py-1.5 text-center text-xs font-bold uppercase tracking-[0.2em] text-ink">
              {map.stage.label}
            </div>
          )}
          <div className="flex flex-wrap items-start justify-center gap-4">
            {placed(map.sections).map((section) => (
              <div key={section.id} className="max-w-full space-y-1.5 overflow-x-auto rounded-2xl border-2 p-3" style={{ borderColor: section.colour }}>
                <div className="flex items-baseline justify-between gap-3">
                  <p className="font-semibold">{section.name}</p>
                  <p className="text-gold-2">{money(section.price, event.currency || "ZAR")}</p>
                </div>
                {section.rows.map((row) => (
                  <div key={row.label} className={section.layout?.kind === "tables" ? "flex flex-wrap items-center gap-1 rounded-xl border border-dashed border-line p-1.5" : "flex items-center gap-1"}>
                    <span className={section.layout?.kind === "tables" ? "w-full text-xs font-semibold text-paper/80" : "w-6 shrink-0 text-xs text-paper/75"}>
                      {section.layout?.kind === "tables" ? `Table ${row.label}` : row.label}
                    </span>
                    {withAisles(row.seats, section.layout?.kind === "tables" ? [] : section.layout?.aisles).map((seat, i) => {
                      if (!seat) return <span key={`gap${i}`} className="w-4 shrink-0" aria-hidden />;
                      const selected = picked.includes(seat.id);
                      const taken = seat.status !== "available";
                      return (
                        <button
                          key={seat.id}
                          type="button"
                          disabled={taken}
                          aria-pressed={selected}
                          onClick={() => toggle(seat.id, seat.status)}
                          className={`h-8 w-8 shrink-0 rounded-md border text-xs font-semibold ${
                            selected ? "border-gold bg-gold text-ink" : taken ? "border-line bg-line/40 text-paper/70 line-through" : "bg-transparent text-paper"
                          }`}
                          style={!selected && !taken ? { borderColor: section.colour } : undefined}
                          aria-label={`${section.name} ${section.layout?.kind === "tables" ? "table" : "row"} ${row.label} seat ${seat.number}, ${selected ? "picked" : seat.status}`}
                          title={`${seatLabel(section.layout?.kind, row.label, seat.number)}${taken ? " is taken" : ""}`}
                        >
                          {seat.number}
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            ))}
          </div>
          <p className="text-sm text-paper/75">
            {picked.length
              ? `Picked: ${pickedLabels(map, picked).join(", ")} · ${money(pickedTotal(map, picked), event.currency || "ZAR")}`
              : "Tap a seat to pick it. Struck seats are already taken."}
          </p>
          <Button className="w-full" disabled={busy || !picked.length} onClick={holdSeats}>
            Hold {picked.length || ""} {picked.length === 1 ? "seat" : "seats"} for 10 minutes
          </Button>
        </div>
      ) : (
        <TicketPicker event={{ ...event, ticketTypes: gaTypes.length ? gaTypes : event.ticketTypes }} embedded={embedded} />
      )}
    </div>
  );
}

/** Front-to-back, left-to-right, the way the organiser placed sections in the planner. */
function placed(sections: SeatMap["sections"]) {
  return [...sections].sort((a, b) => {
    const dy = Math.round((a.layout?.y ?? 0) / 10) - Math.round((b.layout?.y ?? 0) / 10);
    return dy || (a.layout?.x ?? 0) - (b.layout?.x ?? 0);
  });
}

function pickedLabels(map: SeatMap, ids: string[]) {
  const out: string[] = [];
  for (const s of map.sections) for (const r of s.rows) for (const seat of r.seats) if (ids.includes(seat.id)) out.push(seatLabel(s.layout?.kind, r.label, seat.number));
  return out;
}

function pickedTotal(map: SeatMap, ids: string[]) {
  let sum = 0;
  for (const s of map.sections) for (const r of s.rows) for (const seat of r.seats) if (ids.includes(seat.id)) sum += Number(s.price) || 0;
  return sum;
}
