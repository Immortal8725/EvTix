"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api, zar } from "@/lib/api";

/** Optional refund cover at checkout. Off by default; the buyer must tick it. */
export function InsuranceAddon({ orderId, onChange }: { orderId: string; onChange: () => void }) {
  const [quote, setQuote] = useState<{ premium: number; cover: number } | null>(null);
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api<{ premium: number; cover: number }>(`/api/v1/orders/${orderId}/insurance`).then(setQuote).catch(() => setQuote(null));
  }, [orderId]);
  if (!quote) return null;
  return (
    <label className="flex items-start gap-3 rounded-xl border border-gold/30 bg-gold/5 p-3 text-sm" data-testid="insurance-addon">
      <input
        type="checkbox"
        className="mt-1 accent-gold"
        checked={on}
        disabled={busy}
        onChange={async (e) => {
          const want = e.target.checked;
          setBusy(true);
          try {
            await api(`/api/v1/orders/${orderId}/insurance`, { method: "PUT", body: JSON.stringify({ insured: want }) });
            setOn(want);
            onChange();
          } catch (err) {
            toast.error((err as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      />
      <span>
        <span className="font-semibold">Refund cover for {zar(quote.premium)}</span>
        <span className="block text-xs opacity-80">
          Can&apos;t make it because of illness, injury, a family emergency or transport? Claim back {zar(quote.cover)}. Optional.
        </span>
      </span>
    </label>
  );
}
