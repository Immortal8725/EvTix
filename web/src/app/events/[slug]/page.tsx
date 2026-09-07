"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api, getToken, zar, when } from "@/lib/api";
import { Badge, Button } from "@/components/ui";

type TicketType = {
  id: string;
  name: string;
  price: number;
  quantityAvailable: number;
  description?: string;
  soldOut: boolean;
  maxPerOrder: number;
};

type Event = {
  id: string;
  title: string;
  description: string;
  category: string;
  bannerImageUrl?: string;
  startDateTime: string;
  endDateTime: string;
  venueName: string;
  venueAddress: string;
  city: string;
  ageRestriction: string;
  soldOut: boolean;
  feeAbsorbed: boolean;
  refundPolicy: string;
  ticketTypes: TicketType[];
  organizer?: { businessName: string };
};

export default function EventPage() {
  const { slug } = useParams<{ slug: string }>();
  const router = useRouter();
  const [event, setEvent] = useState<Event | null>(null);
  const [qty, setQty] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<Event>(`/api/v1/events/${slug}`).then(setEvent).catch((e) => toast.error(e.message));
  }, [slug]);

  if (!event) return <p className="text-paper/60">Loading event…</p>;

  const items = event.ticketTypes
    .map((t) => ({ ticketTypeId: t.id, quantity: qty[t.id] || 0, price: Number(t.price), name: t.name }))
    .filter((i) => i.quantity > 0);
  const subtotal = items.reduce((s, i) => s + i.price * i.quantity, 0);
  const count = items.reduce((s, i) => s + i.quantity, 0);
  const fee = event.feeAbsorbed ? 0 : subtotal * 0.03 + 2 * count;

  async function buy() {
    if (!getToken()) {
      router.push("/login");
      return;
    }
    if (!items.length) {
      toast.error("Pick a ticket type");
      return;
    }
    setBusy(true);
    try {
      const order = await api<{ id: string }>("/api/v1/orders", {
        method: "POST",
        body: JSON.stringify({ eventId: event!.id, items }),
      });
      router.push(`/checkout/${order.id}`);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function waitlist(id: string) {
    if (!getToken()) {
      router.push("/login");
      return;
    }
    try {
      const r = await api<{ position: number }>(`/api/v1/waitlist/${id}/join`, { method: "POST" });
      toast.success(`You’re #${r.position} on the waitlist. We’ll WhatsApp you.`);
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  async function split(typeId: string) {
    if (!getToken()) {
      router.push("/login");
      return;
    }
    const n = Number(prompt("How many tickets to split?", "4") || "0");
    if (n < 2) return;
    const phones = prompt("Friend numbers, comma separated", "0823333333") || "";
    try {
      const g = await api<{ id: string }>("/api/v1/group-bookings", {
        method: "POST",
        body: JSON.stringify({
          eventId: event.id,
          ticketTypeId: typeId,
          totalTickets: n,
          phones: phones.split(",").map((p) => p.trim()).filter(Boolean),
          paymentDeadlineHours: 24,
        }),
      });
      router.push(`/split/${g.id}`);
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[1.3fr_.7fr]">
      <div>
        <div className="overflow-hidden rounded-[1.4rem] border border-[var(--line)]">
          {event.bannerImageUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={event.bannerImageUrl} alt="" className="h-72 w-full object-cover" />
          )}
        </div>
        <p className="mt-5 text-gold">{when(event.startDateTime)}</p>
        <h1 className="mt-1 font-display text-5xl">{event.title}</h1>
        <p className="mt-2 text-paper/65">
          {event.venueName} · {event.venueAddress} · {event.city}
        </p>
        <div className="mt-3 flex gap-2">
          <Badge>{event.category}</Badge>
          <Badge tone="mute">{event.ageRestriction === "none" ? "All ages" : event.ageRestriction}</Badge>
          {event.organizer && <Badge tone="moss">{event.organizer.businessName}</Badge>}
        </div>
        <p className="mt-6 max-w-2xl whitespace-pre-wrap text-paper/80">{event.description}</p>
        <p className="mt-6 text-sm text-paper/50">Refunds: {event.refundPolicy}</p>
      </div>
      <aside className="card h-fit space-y-4 p-5">
        <h2 className="font-display text-2xl">Tickets</h2>
        {event.ticketTypes.map((t) => (
          <div key={t.id} className="rounded-2xl border border-[var(--line)] p-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-semibold">{t.name}</p>
                <p className="text-sm text-paper/55">{t.description}</p>
                <p className="mt-1 text-gold">{zar(t.price)}</p>
                <p className="text-xs text-paper/45">{t.quantityAvailable} left</p>
              </div>
              {t.soldOut ? (
                <Button variant="ghost" onClick={() => waitlist(t.id)}>
                  Waitlist
                </Button>
              ) : (
                <select
                  className="rounded-xl border border-[var(--line)] bg-black/30 px-2 py-1"
                  value={qty[t.id] || 0}
                  onChange={(e) => setQty({ ...qty, [t.id]: Number(e.target.value) })}
                >
                  {Array.from({ length: Math.min(t.maxPerOrder, t.quantityAvailable) + 1 }, (_, i) => (
                    <option key={i} value={i}>
                      {i}
                    </option>
                  ))}
                </select>
              )}
            </div>
            {!t.soldOut && (
              <button className="mt-2 text-xs text-gold underline" onClick={() => split(t.id)}>
                Split with friends
              </button>
            )}
          </div>
        ))}
        <div className="flex justify-between text-sm">
          <span>Subtotal</span>
          <span>{zar(subtotal)}</span>
        </div>
        <div className="flex justify-between text-sm text-paper/60">
          <span>Platform fee</span>
          <span>{event.feeAbsorbed ? "Absorbed" : zar(fee)}</span>
        </div>
        <Button className="w-full" disabled={busy} onClick={buy}>
          Hold tickets · 10 min
        </Button>
      </aside>
    </div>
  );
}
