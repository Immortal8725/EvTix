"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api, getToken, money } from "@/lib/api";
import type { Event } from "@/lib/server";
import { Button } from "@/components/ui";

export function TicketPicker({ event, embedded = false }: { event: Event; embedded?: boolean }) {
  const router = useRouter();
  const [qty, setQty] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState(false);
  const [drinks, setDrinks] = useState<{ id: string; name: string; price: number }[]>([]);
  const [drinkQty, setDrinkQty] = useState<Record<string, number>>({});
  const cur = event.currency || "ZAR";

  useEffect(() => {
    api<{ drinks: { id: string; name: string; price: number }[] }>(`/api/v1/events/${event.id}/drinks`)
      .then((d) => setDrinks(d.drinks || []))
      .catch(() => {});
  }, [event.id]);

  const ga = event.ticketTypes.filter((t) => t.description !== "seated-section");
  const types = ga.length ? ga : event.ticketTypes;
  const items = types
    .map((t) => ({ ticketTypeId: t.id, quantity: qty[t.id] || 0, price: Number(t.price), name: t.name }))
    .filter((i) => i.quantity > 0);
  const subtotal = items.reduce((s, i) => s + i.price * i.quantity, 0);
  const count = items.reduce((s, i) => s + i.quantity, 0);
  const fee = event.feeAbsorbed || subtotal === 0 ? 0 : subtotal * 0.03 + 2 * count;
  const drinkLines = drinks
    .map((d) => ({ drinkItemId: d.id, quantity: drinkQty[d.id] || 0, price: Number(d.price), name: d.name }))
    .filter((i) => i.quantity > 0);
  const drinkTotal = drinkLines.reduce((s, i) => s + i.price * i.quantity, 0);
  const levy = event.musicRights && subtotal > 0 ? subtotal * 0.04 : 0;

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
        body: JSON.stringify({ eventId: event.id, items }),
      });
      if (drinkLines.length) {
        await api(`/api/v1/orders/${order.id}/drinks`, {
          method: "POST",
          body: JSON.stringify({ items: drinkLines }),
        });
      }
      if (embedded && typeof window !== "undefined") window.top?.location.assign(`/checkout/${order.id}`);
      else router.push(`/checkout/${order.id}`);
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
    <aside className="card h-fit space-y-4 p-5">
      <h2 className="font-display text-2xl">Tickets</h2>
      {types.map((t) => (
        <div key={t.id} className="rounded-2xl border border-[var(--line)] p-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-semibold">{t.name}</p>
              <p className="text-sm text-paper/55">{t.description}</p>
              {t.studentOnly && <p className="text-xs text-gold">Verified university email</p>}
              <p className="mt-1 text-gold">{Number(t.price) === 0 ? "Free" : money(t.price, cur)}</p>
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
      {!!drinks.length && (
        <div>
          <h3 className="font-display text-xl">Pre-order bar</h3>
          {drinks.map((d) => (
            <div key={d.id} className="mt-2 flex items-center justify-between text-sm">
              <span>
                {d.name} · {money(d.price, cur)}
              </span>
              <select
                className="rounded-xl border border-[var(--line)] bg-black/30 px-2 py-1"
                value={drinkQty[d.id] || 0}
                onChange={(e) => setDrinkQty({ ...drinkQty, [d.id]: Number(e.target.value) })}
              >
                {[0, 1, 2, 3, 4].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>
      )}
      <div className="flex justify-between text-sm">
        <span>Subtotal</span>
        <span>{money(subtotal, cur)}</span>
      </div>
      {levy > 0 && (
        <div className="flex justify-between text-sm text-paper/60">
          <span>SAMRO / SAMPRA</span>
          <span>{money(levy, cur)}</span>
        </div>
      )}
      {drinkTotal > 0 && (
        <div className="flex justify-between text-sm text-paper/60">
          <span>Bar tab</span>
          <span>{money(drinkTotal, cur)}</span>
        </div>
      )}
      <div className="flex justify-between text-sm text-paper/60">
        <span>Platform fee</span>
        <span>{event.feeAbsorbed ? "Absorbed" : money(fee, cur)}</span>
      </div>
      <Button className="w-full" disabled={busy} onClick={buy}>
        Hold tickets · 10 min
      </Button>
    </aside>
  );
}
