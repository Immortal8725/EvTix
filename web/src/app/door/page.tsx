"use client";

import Link from "next/link";
import Image from "next/image";
import { QRCodeSVG } from "qrcode.react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ActionButton } from "@/components/action-button";
import { api, getToken, getUser, money, setStaffToken } from "@/lib/api";
import { Button, Field, Input, Select } from "@/components/ui";
import { canUseTill, tillRefusal } from "@/lib/door";

type EventCard = { id: string; title: string; ticketTypes?: { id: string; name: string; price: number }[] };
type Slip = { bookingReference: string; holderName: string; seatLabel?: string; qrData?: string; sealed?: boolean };
type CashSale = {
  paid: boolean;
  paidOnline: boolean;
  cashRecorded?: boolean;
  status: string;
  message?: string;
  amount?: number;
  currency?: string;
  buyerName?: string;
  tickets?: Slip[];
  checkoutPath?: string;
  configured?: boolean;
};
type Badge = { kind: string; name: string; detail?: string; code: string; event: string; venue?: string; ticket: boolean };
type Audit = { id: string; action: string; tender?: string; amount?: number; note?: string; onlinePayment: boolean };

export default function DoorPage() {
  const [events, setEvents] = useState<EventCard[]>([]);
  const [eventId, setEventId] = useState("");
  const [types, setTypes] = useState<{ id: string; name: string; price: number }[]>([]);
  const [typeId, setTypeId] = useState("");
  const [qty, setQty] = useState("1");
  const [buyer, setBuyer] = useState("");
  const [phone, setPhone] = useState("");
  const [pin, setPin] = useState("");
  const [ready, setReady] = useState(false);
  const [sale, setSale] = useState<CashSale | null>(null);
  const [badge, setBadge] = useState<Badge | null>(null);
  const [kind, setKind] = useState("guest");
  const [badgeName, setBadgeName] = useState("");
  const [detail, setDetail] = useState("");
  const [audit, setAudit] = useState<Audit[]>([]);
  const [refused, setRefused] = useState("");

  useEffect(() => {
    setStaffToken(null); // each visit unlocks afresh, as before
    const user = getUser();
    if (getToken() && user && canUseTill(user.role)) setReady(true);
    else if (getToken() && user) setRefused(tillRefusal(user.role));
    api<{ events: EventCard[] }>("/api/v1/events")
      .then((d) => setEvents(d.events || []))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!eventId) return;
    api<EventCard>(`/api/v1/events/${eventId}`)
      .then((event) => {
        setTypes(event.ticketTypes || []);
        setTypeId(event.ticketTypes?.[0]?.id || "");
      })
      .catch(() => undefined);
    if (ready) {
      api<{ entries: Audit[] }>(`/api/v1/door/audit?eventId=${eventId}`)
        .then((d) => setAudit(d.entries || []))
        .catch(() => undefined);
    }
  }, [eventId, ready]);

  async function unlock() {
    const res = await api<{ staffToken: string; role: string; event: { id: string } }>("/api/v1/staff/login", {
      method: "POST",
      body: JSON.stringify({ phone, pin, eventId }),
    });
    // Kept apart from the signed-in account, so unlocking the till never changes your role.
    setStaffToken(res.staffToken);
    setPhone("");
    setPin("");
    if (!canUseTill(res.role)) {
      setRefused(tillRefusal(res.role));
      return { tone: "bad" as const, label: "✗ Supervisors only" };
    }
    setReady(true);
    setRefused("");
    toast.success("Door till unlocked");
    return { tone: "ok" as const, label: "Unlocked ✓" };
  }

  async function sell(tender: "cash" | "card") {
    const result = await api<CashSale>("/api/v1/door/sales", {
      method: "POST",
      body: JSON.stringify({ eventId, ticketTypeId: typeId, quantity: Number(qty), tender, buyerName: buyer }),
    });
    setSale(result);
    if (tender === "card" && result.checkoutPath) {
      window.location.assign(result.checkoutPath);
      return { tone: "ok" as const, label: "Opening card checkout…" };
    }
    toast.success("Cash recorded. This is not an online payment.");
    const d = await api<{ entries: Audit[] }>(`/api/v1/door/audit?eventId=${eventId}`);
    setAudit(d.entries || []);
    return { tone: "ok" as const, label: "Cash recorded ✓" };
  }

  async function printBadge() {
    const printed = await api<Badge>("/api/v1/door/badges", {
      method: "POST",
      body: JSON.stringify({ eventId, kind, name: badgeName, detail }),
    });
    setBadge(printed);
    return { tone: "ok" as const, label: "Badge ready ✓" };
  }

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <div>
        <p className="text-xs uppercase tracking-[0.2em] text-gold">Box office</p>
        <h1 className="font-display text-5xl">Door till</h1>
        <p className="mt-2 max-w-xl text-paper/75">
          Only supervisors run the till. Cash is written into the audit and stays separate from online payment. Card uses the normal online checkout and stays unpaid until the provider confirms it.
        </p>
      </div>

      {refused && (
        <div className="card space-y-2 p-5">
          <p className="text-xs uppercase tracking-[0.2em] text-gold">Supervisors only</p>
          <h2 className="font-display text-3xl">Door till locked</h2>
          <p>{refused}</p>
          <Link href="/scanner" className="text-gold">Go to ticket scanning</Link>
        </div>
      )}

      {!ready ? (
        <div className="card space-y-3 p-5">
          <Field label="Event">
            <Select value={eventId} onChange={(e) => setEventId(e.target.value)}>
              <option value="">Select event</option>
              {events.map((event) => (
                <option key={event.id} value={event.id}>{event.title}</option>
              ))}
            </Select>
          </Field>
          <Field label="Staff phone">
            <Input value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="username" />
          </Field>
          <Field label="PIN">
            <Input value={pin} onChange={(e) => setPin(e.target.value)} type="password" autoComplete="current-password" />
          </Field>
          <ActionButton className="w-full" busyLabel="Unlocking…" run={unlock} disabled={!eventId} label="Unlock door till" />
        </div>
      ) : (
        <>
          <section className="card space-y-4 p-5">
            <h2 className="font-display text-3xl">Sell a ticket</h2>
            <Field label="Event">
              <Select value={eventId} onChange={(e) => setEventId(e.target.value)}>
                <option value="">Select event</option>
                {events.map((event) => (
                  <option key={event.id} value={event.id}>{event.title}</option>
                ))}
              </Select>
            </Field>
            <Field label="Ticket">
              <Select value={typeId} onChange={(e) => setTypeId(e.target.value)}>
                {types.map((type) => (
                  <option key={type.id} value={type.id}>{type.name} · {money(type.price)}</option>
                ))}
              </Select>
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Quantity">
                <Input value={qty} onChange={(e) => setQty(e.target.value)} inputMode="numeric" />
              </Field>
              <Field label="Guest name">
                <Input value={buyer} onChange={(e) => setBuyer(e.target.value)} />
              </Field>
            </div>
            <div className="flex flex-wrap gap-2">
              <ActionButton variant="ember" busyLabel="Recording…" run={() => sell("cash")} label="Record cash" />
              <ActionButton variant="ghost" busyLabel="Starting…" run={() => sell("card")} label="Card checkout" />
            </div>
            <p className="text-sm text-paper/70">Card checkout does not mark the order paid. Cash never touches the online paid state.</p>
          </section>

          {sale?.cashRecorded && (
            <section className="day space-y-3 p-5">
              <p className="text-xs uppercase tracking-[0.2em]">Cash slip · not an online payment</p>
              <h2 className="font-display text-3xl">{sale.buyerName}</h2>
              <p>{sale.message}</p>
              <p className="font-semibold">{money(sale.amount, sale.currency)} · {sale.status}</p>
              {(sale.tickets || []).map((ticket) => (
                <div key={ticket.bookingReference} className="rounded-2xl border border-black/10 bg-white p-4 text-center">
                  <p className="mb-2 flex items-center justify-center gap-2 text-xs font-semibold uppercase tracking-widest text-neutral-800 [color-scheme:light]">
                    <Image src="/azantix-brand-icon.svg" alt="" width={28} height={28} className="shrink-0" unoptimized />
                    Azantix ticket
                  </p>
                  <p className="font-display text-2xl">{ticket.holderName}</p>
                  <p>{ticket.seatLabel}</p>
                  <p className="font-mono">{ticket.bookingReference}</p>
                  {ticket.qrData ? (
                    <div className="mt-3 inline-block bg-white p-2">
                      <QRCodeSVG value={ticket.qrData} size={180} />
                    </div>
                  ) : (
                    <p className="mt-3">QR is still sealed.</p>
                  )}
                </div>
              ))}
              <Button variant="paper" onClick={() => window.print()}>Print ticket</Button>
            </section>
          )}

          <section className="card space-y-4 p-5">
            <h2 className="font-display text-3xl">Badge</h2>
            <p className="text-sm text-paper/70">Crew, vendor, and guest badges are not tickets and are not online payments.</p>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Kind">
                <Select value={kind} onChange={(e) => setKind(e.target.value)}>
                  <option value="crew">Crew</option>
                  <option value="vendor">Vendor</option>
                  <option value="guest">Guest</option>
                </Select>
              </Field>
              <Field label="Name">
                <Input value={badgeName} onChange={(e) => setBadgeName(e.target.value)} />
              </Field>
              <Field label="Detail">
                <Input value={detail} onChange={(e) => setDetail(e.target.value)} />
              </Field>
            </div>
            <ActionButton busyLabel="Preparing…" run={printBadge} disabled={!eventId} label="Print badge" />
            {badge && (
              <div className="day mx-auto max-w-sm space-y-2 p-6 text-center">
                <p className="text-xs uppercase tracking-[0.2em]">Azantix · {badge.kind}</p>
                <h3 className="font-display text-4xl">{badge.name}</h3>
                <p>{badge.detail}</p>
                <p className="font-semibold">{badge.event}</p>
                <p className="font-mono text-sm">{badge.code}</p>
                <Button variant="paper" onClick={() => window.print()}>Print</Button>
              </div>
            )}
          </section>

          <section className="space-y-3">
            <h2 className="font-display text-3xl">Audit</h2>
            {audit.map((row) => (
              <div key={row.id} className="card p-4 text-sm">
                <p className="font-semibold">{row.action}{row.tender ? ` · ${row.tender}` : ""}{row.amount != null ? ` · ${money(row.amount)}` : ""}</p>
                <p className="text-paper/75">{row.note}</p>
              </div>
            ))}
            {!audit.length && <p className="text-paper/70">No door sales yet.</p>}
          </section>
        </>
      )}
    </div>
  );
}
