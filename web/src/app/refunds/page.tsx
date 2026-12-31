"use client";

import { InfiniteList } from "@/components/infinite-list";
import { useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Badge, Button } from "@/components/ui";
import { api, when, zar } from "@/lib/api";
import { daysLeft, KIND, Offer, Refund, STATUS } from "@/lib/refunds";

type Mine = { refunds: Refund[]; postponedOffers: Offer[]; promiseBusinessDays: number };

export default function MyRefunds() {
  const [d, setD] = useState<Mine | null>(null);

  async function load() {
    try {
      setD(await api<Mine>("/api/v1/refunds/my"));
    } catch (e) {
      toast.error((e as Error).message);
    }
  }
  useEffect(() => {
    load();
  }, []);

  async function take(o: Offer) {
    if (!window.confirm(`Take a full refund of ${zar(o.amount)} for ${o.event}? Your tickets will stop working.`)) return;
    try {
      await api(`/api/v1/orders/${o.orderId}/postponed-refund`, { method: "POST" });
      toast.success("Refund started");
      load();
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  if (!d) return <p>Loading your refunds…</p>;
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <h1 className="font-display text-4xl">My refunds</h1>
      <p className="text-sm text-paper/70">
        Refund windows are set by each organiser.{" "}
        <Link href="/refund-policy" className="text-gold hover:underline">Read the Refund &amp; Cancellation policy</Link>
      </p>
      <p className="text-paper/70">
        If an event is cancelled you get everything back automatically, fees included. If it moves, you choose: keep your ticket or take a full
        refund. Money reaches you within {d.promiseBusinessDays} business days.
      </p>
      {d.postponedOffers.length > 0 && (
        <section className="space-y-3" aria-labelledby="offers">
          <h2 id="offers" className="font-display text-2xl">Events that moved</h2>
          <InfiniteList>
            {d.postponedOffers.map((o) => (
            <div key={o.orderId} className="card space-y-2 p-5">
              <p className="font-semibold">{o.event}</p>
              <p className="text-sm text-paper/70">
                New date: {when(o.newStart)}. Your ticket still works. Full refund available for {daysLeft(o.refundUntil)} more day(s).
              </p>
              <Button variant="ghost" onClick={() => take(o)}>Refund me {zar(o.amount)}</Button>
            </div>
          ))}
          </InfiniteList>
        </section>
      )}
      <section className="space-y-3" aria-labelledby="list">
        <h2 id="list" className="font-display text-2xl">Refund tracker</h2>
        {d.refunds.length === 0 && <p className="text-paper/70">No refunds yet.</p>}
        <InfiniteList>
          {d.refunds.map((r) => (
          <article key={r.id} className="card space-y-3 p-5">
            <div className="flex items-center justify-between gap-3">
              <p className="font-semibold">{r.event}</p>
              <Badge tone={r.status === "paid" ? "moss" : "mute"}>{STATUS[r.status] || r.status}</Badge>
            </div>
            <p className="text-sm text-paper/70">
              {KIND[r.kind] || r.kind} · {zar(r.amount)}
              {r.credit > 0 ? ` + ${zar(r.credit)} Azantix credit` : ""}
            </p>
            <ol className="space-y-1 text-sm">
              {r.timeline.map((s) => (
                <li key={s.label} className={s.done ? "text-moss" : "text-paper/70"}>
                  <span aria-hidden="true">{s.done ? "✓ " : "○ "}</span>
                  {s.label}
                  <span className="sr-only">{s.done ? " (done)" : " (not yet)"}</span>
                </li>
              ))}
            </ol>
          </article>
        ))}
        </InfiniteList>
      </section>
    </div>
  );
}
