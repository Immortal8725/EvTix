"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { api, getToken, zar } from "@/lib/api";
import { Button, Input } from "@/components/ui";
import { AttendanceInsights, type Insights } from "@/components/attendance-insights";
import { cashlessOutstanding, pricingProblem, randFromCents } from "@/lib/extras";

type Tier = { id: string; name: string; price: number; basePrice: number; dynamic: boolean; min: number | null; max: number | null };
type Cover = { enabled: boolean; policies: number; premiums: number; claimed: number; note: string };
type Cash = { wallets: number; wristbands: number; balanceCents: number; topupCents: number; chargeCents: number; refundCents: number; offlineCharges: number; recent: { kind: string; amountCents: number; offline: boolean; at: string }[] };

export default function ExtrasPage() {
  const { id } = useParams<{ id: string }>();
  const [tiers, setTiers] = useState<Tier[]>([]);
  const [cover, setCover] = useState<Cover | null>(null);
  const [cash, setCash] = useState<Cash | null>(null);
  const [ins, setIns] = useState<Insights | null>(null);
  const [err, setErr] = useState("");

  const load = useCallback(() => {
    const base = `/api/v1/organizer/events/${id}`;
    api<Tier[]>(`${base}/dynamic-pricing`).then(setTiers).catch((e) => setErr((e as Error).message));
    api<Cover>(`${base}/refund-cover`).then(setCover).catch(() => {});
    api<Cash>(`${base}/cashless/summary`).then(setCash).catch(() => {});
    api<Insights>(`${base}/attendance-insights`).then(setIns).catch(() => {});
  }, [id]);

  useEffect(() => {
    if (!getToken()) return setErr("Log in as the organiser to manage these settings.");
    load();
  }, [load]);

  async function toggleCover() {
    if (!cover) return;
    try {
      setCover(await api<Cover>(`/api/v1/organizer/events/${id}/refund-cover`, { method: "PUT", body: JSON.stringify({ enabled: !cover.enabled }) }));
      toast.success(cover.enabled ? "Refund cover turned off" : "Refund cover turned on");
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  if (err) return <p className="card p-5 text-sm">{err}</p>;

  return (
    <div className="space-y-6">
      <Link href="/organizer" className="text-sm text-gold">← Dashboard</Link>
      <h1 className="font-display text-3xl">Pricing, cover and cashless</h1>

      <section className="card space-y-3 p-5">
        <h2 className="font-display text-xl">Demand pricing</h2>
        <p className="text-sm text-paper/75">Optional. Prices move within your limits every 15 minutes. An explorer&apos;s price is locked once they reserve.</p>
        {tiers.map((t) => <TierRow key={t.id} eventId={id} tier={t} onSaved={load} />)}
        {!tiers.length && <p className="text-sm text-paper/75">No ticket types yet.</p>}
      </section>

      <section className="card space-y-3 p-5">
        <h2 className="font-display text-xl">Refund cover</h2>
        {cover ? (
          <>
            <p className="text-sm text-paper/75">Explorers can add cover at checkout. {cover.note}</p>
            <div className="grid gap-3 sm:grid-cols-3 text-sm">
              <p>Policies: <strong>{cover.policies}</strong></p>
              <p>Premiums: <strong>{zar(Number(cover.premiums))}</strong></p>
              <p>Claims: <strong>{cover.claimed}</strong></p>
            </div>
            <Button onClick={toggleCover}>{cover.enabled ? "Turn off for this event" : "Offer refund cover"}</Button>
          </>
        ) : <p className="text-sm text-paper/75">Loading…</p>}
      </section>

      <section className="card space-y-3 p-5">
        <h2 className="font-display text-xl">Cashless</h2>
        {cash ? (
          <>
            <div className="grid gap-3 sm:grid-cols-3 text-sm">
              <p>Wallets: <strong>{cash.wallets}</strong></p>
              <p>Wristbands: <strong>{cash.wristbands}</strong></p>
              <p>Balance held: <strong>{randFromCents(Number(cash.balanceCents))}</strong></p>
              <p>Top-ups: <strong>{randFromCents(Number(cash.topupCents))}</strong></p>
              <p>Spent at bars: <strong>{randFromCents(Number(cash.chargeCents))}</strong></p>
              <p>Refunded: <strong>{randFromCents(Number(cash.refundCents))}</strong></p>
            </div>
            <p className="text-sm text-paper/75">Still to spend or refund: {randFromCents(cashlessOutstanding(cash))}. Offline charges to reconcile: {cash.offlineCharges}.</p>
            <ul className="divide-y divide-line/40 text-sm">
              {cash.recent.map((r, i) => (
                <li key={i} className="flex justify-between py-1">
                  <span>{r.kind === "topup" ? "Top-up" : r.kind === "charge" ? "Bar charge" : "Refund"}{r.offline ? " (offline)" : ""}</span>
                  <span>{randFromCents(Number(r.amountCents))} · {new Date(r.at).toLocaleString("en-ZA", { timeZone: "Africa/Johannesburg" })}</span>
                </li>
              ))}
            </ul>
            <p className="text-xs text-paper/70">Totals only. Explorer names are not shown.</p>
          </>
        ) : <p className="text-sm text-paper/75">Loading…</p>}
      </section>

      {ins && <AttendanceInsights data={ins} />}
    </div>
  );
}

function TierRow({ eventId, tier, onSaved }: { eventId: string; tier: Tier; onSaved: () => void }) {
  const [on, setOn] = useState(tier.dynamic);
  const [min, setMin] = useState(String(tier.min ?? Math.round(Number(tier.basePrice) * 0.8)));
  const [max, setMax] = useState(String(tier.max ?? Math.round(Number(tier.basePrice) * 1.3)));
  const [busy, setBusy] = useState(false);

  async function save() {
    if (on) {
      const p = pricingProblem(Number(tier.basePrice), Number(min), Number(max));
      if (p) return toast.error(p);
    }
    setBusy(true);
    try {
      await api(`/api/v1/organizer/events/${eventId}/ticket-types/${tier.id}/dynamic-pricing`, {
        method: "PUT",
        body: JSON.stringify({ enabled: on, min: on ? min : null, max: on ? max : null }),
      });
      toast.success("Pricing saved");
      onSaved();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-xl border border-line/50 p-3 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <strong>{tier.name}</strong>
        <span>Set price {zar(Number(tier.basePrice))} · now {zar(Number(tier.price))}</span>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={on} onChange={(e) => setOn(e.target.checked)} /> Move price with demand
      </label>
      {on && (
        <div className="flex flex-wrap gap-3 text-sm">
          <label>Lowest (R) <Input className="w-28" inputMode="decimal" value={min} onChange={(e) => setMin(e.target.value)} /></label>
          <label>Highest (R) <Input className="w-28" inputMode="decimal" value={max} onChange={(e) => setMax(e.target.value)} /></label>
        </div>
      )}
      <Button onClick={save} disabled={busy}>{busy ? "Saving…" : "Save"}</Button>
    </div>
  );
}
