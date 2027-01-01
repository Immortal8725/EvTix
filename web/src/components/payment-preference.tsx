"use client";

import { useEffect, useState } from "react";
import { api, getToken } from "@/lib/api";

type Option = { id: string; label: string };
type FollowUp = { show: boolean; preference: string | null; options: Option[]; orderStatus: string; stage: string | null };

/**
 * Optional one-tap "How would you have liked to pay?" card.
 * Shown only when the API says this buyer's checkout failed, expired, was abandoned or is still pending.
 * Stores one answer per checkout attempt; the buyer can change it. Nothing is shown for paid orders.
 */
export function PaymentPreferenceCard({ orderId, force = false }: { orderId: string; force?: boolean }) {
  const [data, setData] = useState<FollowUp | null>(null);
  const [saving, setSaving] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (!orderId || !getToken()) return;
    api<FollowUp>(`/api/v1/orders/${orderId}/checkout-follow-up`)
      .then(setData)
      .catch(() => setData(null));
  }, [orderId]);

  if (!data || dismissed) return null;
  if (!data.show && !force) return null;
  if (data.orderStatus === "paid" || data.orderStatus === "claimed" || data.orderStatus === "resold") return null;

  const chosen = data.options.find((o) => o.id === data.preference);

  async function pick(id: string) {
    setSaving(id);
    setError("");
    try {
      const next = await api<FollowUp>(`/api/v1/orders/${orderId}/payment-preference`, {
        method: "POST",
        body: JSON.stringify({ preference: id }),
      });
      setData(next);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(null);
    }
  }

  return (
    <section aria-labelledby="pay-pref-title" data-testid="payment-preference" className="card space-y-3 p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-gold">Optional</p>
          <h2 id="pay-pref-title" className="font-display text-2xl">
            How would you have liked to pay?
          </h2>
        </div>
        <button
          type="button"
          className="shrink-0 whitespace-nowrap text-sm text-paper/70 underline-offset-2 hover:underline"
          onClick={() => setDismissed(true)}
        >
          No thanks
        </button>
      </div>
      <p className="text-sm text-paper/70">
        Your payment didn&apos;t go through. One tap helps us decide which payment options to add. You can change your answer.
      </p>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Payment options">
        {data.options.map((o) => {
          const active = data.preference === o.id;
          return (
            <button
              key={o.id}
              type="button"
              aria-pressed={active}
              disabled={saving !== null}
              onClick={() => pick(o.id)}
              className={
                "rounded-full border px-3.5 py-2 text-sm font-semibold transition " +
                (active ? "border-gold bg-gold text-ink" : "border-line bg-white/5 text-paper hover:border-gold/60")
              }
            >
              {o.label}
            </button>
          );
        })}
      </div>
      {chosen && (
        <p className="text-sm text-action-text" role="status">
          Thanks. You chose {chosen.label}.
        </p>
      )}
      {error && (
        <p className="text-sm text-red-400" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
