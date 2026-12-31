"use client";

import { useRouter } from "next/navigation";
import { allInLabel } from "@/lib/all-in";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { isOnSale, percentOff, saleEndsLabel } from "@/lib/sale";
import { api, getSource, getToken, money, safeNext, setSession } from "@/lib/api";
import type { Event } from "@/lib/server";
import { consentWording } from "@/lib/consent";
import { Button } from "@/components/ui";
import { guestAllowed } from "@/lib/guest";
import { useT } from "@/lib/i18n";

export function TicketPicker({ event, embedded = false }: { event: Event; embedded?: boolean }) {
  const { t } = useT();
  const router = useRouter();
  const [qty, setQty] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState(false);
  const [drinks, setDrinks] = useState<{ id: string; name: string; price: number }[]>([]);
  const [drinkQty, setDrinkQty] = useState<Record<string, number>>({});
  const [splitFor, setSplitFor] = useState<{ id: string; name: string; price: number } | null>(null);
  const [splitCount, setSplitCount] = useState(4);
  const [marketingOptIn, setMarketingOptIn] = useState(false);
  const [guest, setGuest] = useState<null | { phone: string; otp: string; sent: boolean }>(null);
  const cur = event.currency || "ZAR";

  useEffect(() => {
    // WhatsApp links carry ?type=<ticketTypeId>&qty=<n> so the chat choice is pre-filled.
    const sp = new URLSearchParams(window.location.search);
    const type = sp.get("type");
    const n = Math.min(10, Math.max(1, Number(sp.get("qty")) || 1));
    if (type && event.ticketTypes.some((t) => t.id === type)) {
      setQty({ [type]: n });
      return;
    }
    const raw = sessionStorage.getItem(`evtix.qty.${event.id}`);
    if (!raw) return;
    try {
      setQty(JSON.parse(raw) as Record<string, number>);
    } catch {
      sessionStorage.removeItem(`evtix.qty.${event.id}`);
    }
  }, [event.id, event.ticketTypes]);

  function signIn() {
    sessionStorage.setItem(`evtix.qty.${event.id}`, JSON.stringify(qty));
    router.push(`/login?next=${encodeURIComponent(safeNext(`/events/${event.slug}`))}`);
  }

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
  const fee = event.feeAbsorbed || subtotal === 0 ? 0 : subtotal * 0.03 + 3.5 * count;
  const drinkLines = drinks
    .map((d) => ({ drinkItemId: d.id, quantity: drinkQty[d.id] || 0, price: Number(d.price), name: d.name }))
    .filter((i) => i.quantity > 0);
  const drinkTotal = drinkLines.reduce((s, i) => s + i.price * i.quantity, 0);
  const levy = event.musicRights && subtotal > 0 ? subtotal * 0.04 : 0;

  async function afterOrder(orderId: string) {
    if (drinkLines.length) {
      await api(`/api/v1/orders/${orderId}/drinks`, { method: "POST", body: JSON.stringify({ items: drinkLines }) });
    }
    if (embedded && typeof window !== "undefined") window.top?.location.assign(`/checkout/${orderId}`);
    else router.push(`/checkout/${orderId}`);
  }

  async function sendGuestCode() {
    if (!guest?.phone.trim()) return toast.error(t("picker.enterPhone"));
    setBusy(true);
    try {
      await api("/api/v1/auth/otp/request", { method: "POST", body: JSON.stringify({ phone: guest.phone }) });
      setGuest({ ...guest, sent: true });
      toast.success("If this number can take SMS, a code is on the way");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function guestBuy() {
    if (!guest?.otp.trim()) return toast.error("Enter the code from the SMS");
    setBusy(true);
    try {
      const r = await api<{ accessToken: string; user: Parameters<typeof setSession>[1]; order: { id: string } }>("/api/v1/auth/guest-order", {
        method: "POST",
        body: JSON.stringify({ phone: guest.phone, otp: guest.otp, eventId: event.id, items, trackingCode: getSource(), marketingOptIn }),
      });
      setSession(r.accessToken, r.user);
      await afterOrder(r.order.id);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function buy() {
    if (!items.length) {
      toast.error(t("picker.pickType"));
      return;
    }
    if (!getToken()) {
      if (guestAllowed(event)) setGuest({ phone: "", otp: "", sent: false });
      else signIn();
      return;
    }
    setBusy(true);
    try {
      const order = await api<{ id: string }>("/api/v1/orders", {
        method: "POST",
        body: JSON.stringify({ eventId: event.id, items, trackingCode: getSource(), marketingOptIn }),
      });
      await afterOrder(order.id);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function waitlist(id: string) {
    if (!getToken()) {
      signIn();
      return;
    }
    try {
      const r = await api<{ position: number }>(`/api/v1/waitlist/${id}/join`, { method: "POST" });
      toast.success(`You’re #${r.position} on the waitlist. We’ll WhatsApp you.`);
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  function openSplit(type: { id: string; name: string; price: number }) {
    if (!getToken()) {
      signIn();
      return;
    }
    setSplitFor(type);
    setSplitCount(4);
  }

  async function createSplit() {
    if (!splitFor) return;
    try {
      const g = await api<{ id: string; shareUrl?: string; perPerson?: number }>("/api/v1/group-bookings", {
        method: "POST",
        body: JSON.stringify({
          eventId: event.id,
          ticketTypeId: splitFor.id,
          totalTickets: splitCount,
          phones: [],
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
      <h2 className="font-display text-2xl">{t("picker.tickets")}</h2>
      {types.map((t) => (
        <div key={t.id} className="rounded-2xl border border-[var(--line)] p-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-semibold">{t.name}</p>
              <p className="text-sm text-paper/70">{t.description}</p>
              {t.studentOnly && <p className="text-xs text-gold">Verified university email</p>}
              {isOnSale(t) ? (
                <div className="mt-1" data-testid="sale-price">
                  <p>
                    <span className="mr-2 text-paper/70 line-through">{money(t.wasPrice, cur)}</span>
                    <span className="font-semibold text-gold">{money(t.price, cur)}</span>
                    <span className="ml-2 rounded-full bg-gold/15 px-2 py-0.5 text-xs font-semibold text-gold">{percentOff(t)}% off</span>
                  </p>
                  <p className="text-xs text-paper/70">
                    {saleEndsLabel(t.saleEndsAt)}
                    {t.saleLeft != null ? ` · ${t.saleLeft} left at this price` : ""}
                  </p>
                </div>
              ) : (
                <p className="mt-1 text-gold">{Number(t.price) === 0 ? "Free" : money(t.price, cur)}</p>
              )}
              {allInLabel(Number(t.price), !!event.feeAbsorbed, (n) => money(n, cur)) && (
                <p className="text-xs text-paper/70" data-testid="all-in">{allInLabel(Number(t.price), !!event.feeAbsorbed, (n) => money(n, cur))}</p>
              )}
              <p className="text-xs text-paper/70">{t.quantityAvailable} left</p>
            </div>
            {t.soldOut ? (
              <Button variant="ghost" onClick={() => waitlist(t.id)}>
                Waitlist
              </Button>
            ) : (
              <select
                className="rounded-xl border border-[var(--line)] bg-input px-2 py-1"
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
            <button className="mt-2 text-xs text-gold underline" onClick={() => openSplit({ id: t.id, name: t.name, price: Number(t.basePrice ?? t.price) })}>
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
                className="rounded-xl border border-[var(--line)] bg-input px-2 py-1"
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
        <span>{t("picker.subtotal")}</span>
        <span>{money(subtotal, cur)}</span>
      </div>
      {levy > 0 && (
        <div className="flex justify-between text-sm text-paper/70">
          <span>SAMRO / SAMPRA</span>
          <span>{money(levy, cur)}</span>
        </div>
      )}
      {drinkTotal > 0 && (
        <div className="flex justify-between text-sm text-paper/70">
          <span>Bar tab</span>
          <span>{money(drinkTotal, cur)}</span>
        </div>
      )}
      <div className="flex justify-between text-sm text-paper/70">
        <span>{t("picker.platformFee")}</span>
        <span>{event.feeAbsorbed ? "Absorbed" : money(fee, cur)}</span>
      </div>
      <label className="flex items-start gap-3 text-sm text-paper/80">
        <input
          type="checkbox"
          className="mt-1 h-5 w-5"
          checked={marketingOptIn}
          onChange={(e) => setMarketingOptIn(e.target.checked)}
        />
        <span>{consentWording(event.organizer?.businessName)}</span>
      </label>
      {guest ? (
        <div className="card space-y-3 p-4" data-testid="guest-checkout">
          <p className="font-semibold">{t("picker.guestTitle")}</p>
          <p className="text-sm text-paper/75">{t("picker.guestBody")}</p>
          <label className="block text-sm">
            Cellphone number
            <input
              value={guest.phone}
              onChange={(e) => setGuest({ ...guest, phone: e.target.value })}
              inputMode="tel"
              autoComplete="tel"
              placeholder="082 123 4567"
              className="mt-1 w-full rounded-xl border border-line bg-input px-4 py-2.5"
            />
          </label>
          {guest.sent && (
            <label className="block text-sm">
              Code from the SMS
              <input
                value={guest.otp}
                onChange={(e) => setGuest({ ...guest, otp: e.target.value })}
                inputMode="numeric"
                autoComplete="one-time-code"
                className="mt-1 w-full rounded-xl border border-line bg-input px-4 py-2.5"
              />
            </label>
          )}
          <Button className="w-full" disabled={busy} onClick={guest.sent ? guestBuy : sendGuestCode}>
            {guest.sent ? t("picker.continue") : t("picker.sendCode")}
          </Button>
          <button type="button" className="w-full text-sm text-gold underline" onClick={signIn}>
            I already have an account
          </button>
        </div>
      ) : (
        <Button className="w-full" disabled={busy} onClick={buy}>
          Hold tickets · 10 min
        </Button>
      )}
      {splitFor && (
        <div data-chrome-lock className="fixed inset-x-0 bottom-0 z-50 rounded-t-3xl border border-line bg-card p-5 shadow-2xl">
          <p className="text-xs uppercase tracking-[0.18em] text-gold">Split {splitFor.name}</p>
          <h3 className="mt-1 font-display text-3xl">How many shares?</h3>
          <div className="mt-4 flex items-center gap-4">
            <button className="h-10 w-10 rounded-full border border-line" onClick={() => setSplitCount((n) => Math.max(2, n - 1))} type="button">−</button>
            <span className="font-display text-4xl">{splitCount}</span>
            <button className="h-10 w-10 rounded-full border border-line" onClick={() => setSplitCount((n) => Math.min(10, n + 1))} type="button">+</button>
          </div>
          <p className="mt-3 text-sm text-muted">
            Each person pays {money(shareEach(splitFor.price, event.feeAbsorbed), cur)}, fee included. Split pay uses the normal price, not a sale price. You’ll send the link on WhatsApp. No one else can pay your seat.
          </p>
          <div className="mt-4 flex gap-2">
            <Button className="flex-1" onClick={createSplit}>Add from WhatsApp</Button>
            <Button variant="ghost" onClick={() => setSplitFor(null)}>Close</Button>
          </div>
        </div>
      )}
    </aside>
  );
}

function shareEach(price: number, absorbed?: boolean) {
  if (!price || absorbed) return price;
  return Math.round((price * 1.03 + 3.5) * 100) / 100;
}
