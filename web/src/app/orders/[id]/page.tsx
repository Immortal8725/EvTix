"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api, getToken, zar } from "@/lib/api";
import { eventBlurb, whatsAppHref } from "@/lib/share";
import { Badge, Button } from "@/components/ui";
import { LoadError, Skeleton } from "@/components/states";
import { REFUND_REASONS, refundSummary, type CpaQuote } from "@/lib/refunds";

type Order = {
  id: string;
  status: string;
  total: number;
  event: { title: string; slug: string };
  tickets: { id: string; bookingReference: string; ticketType: string; status: string }[];
  cpaQuote?: CpaQuote;
};

export default function OrderPage() {
  const { id } = useParams<{ id: string }>();
  const [order, setOrder] = useState<Order | null>(null);
  const [share, setShare] = useState("");
  const [origin, setOrigin] = useState("");
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [refundOpen, setRefundOpen] = useState(false);
  const [reason, setReason] = useState(REFUND_REASONS[0]);
  const [refunding, setRefunding] = useState(false);

  useEffect(() => {
    setError("");
    // Cyberforge Pay sends no merchant callback, so on return ask the API to check the payment with Cyberforge Pay
    // server-side before showing the order. Orders paid another way are left unchanged by that check.
    const load = () => api<Order>(`/api/v1/orders/${id}`).then(setOrder).catch((e) => setError((e as Error).message));
    if (getToken()) {
      api(`/api/v1/orders/${id}/cyberforge/verify`, { method: "POST", body: "{}" }).catch(() => {}).finally(load);
    } else {
      load();
    }
    setOrigin(window.location.origin);
    if (getToken()) {
      api<{ code: string }>("/api/v1/invite").then((invite) => setShare(invite.code)).catch(() => {});
    }
  }, [id, attempt]);

  if (error && !order) return <LoadError message={error} onRetry={() => setAttempt((n) => n + 1)} title="We couldn't load your order" />;
  if (!order) return <Skeleton lines={4} label="Loading your order" />;
  const quote = refundSummary(order.cpaQuote, zar);

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <Badge tone={order.status === "paid" ? "moss" : "gold"}>{order.status}</Badge>
      <h1 className="font-display text-4xl">You’re booked</h1>
      <p className="text-paper/70">
        {order.event.title} · {zar(order.total)}. A WhatsApp confirmation is in your message log.
      </p>
      {order.status === "paid" && (
        <div className="card space-y-3 p-5">
          <h2 className="font-display text-2xl">Who’s coming with you?</h2>
          <p className="text-sm text-muted">Send the event, or send one of these tickets to a friend. The old QR dies when they claim it.</p>
          <a
            className="inline-flex rounded-full bg-[#25D366] px-5 py-2.5 text-sm font-semibold text-[#0B1A10]"
            href={whatsAppHref(eventBlurb(order.event.title, "You’re going", `${origin}/events/${order.event.slug}${share ? `?ref=${share}` : ""}`))}
          >
            Send on WhatsApp
          </a>
        </div>
      )}
      <div className="space-y-3">
        {order.tickets.map((t) => (
          <Link key={t.id} href={`/tickets/${t.id}`} className="card block p-4 hover:border-gold/40">
            <p className="text-xs text-gold">{t.bookingReference}</p>
            <p className="font-display text-2xl">{t.ticketType}</p>
            <p className="text-sm text-paper/70">Open QR at the gate</p>
          </Link>
        ))}
      </div>
      {order.status === "paid" && (
        <Button variant="ghost" onClick={() => setRefundOpen(true)}>
          Request refund
        </Button>
      )}
      {refundOpen && (
        <div role="dialog" aria-modal="true" aria-labelledby="refund-title" className="fixed inset-x-0 bottom-0 z-50 rounded-t-3xl border border-line bg-card p-5 shadow-2xl">
          <h2 id="refund-title" className="font-display text-3xl">Refund this order?</h2>
          <p className="mt-2 text-sm" data-testid="refund-amount">{quote.text}</p>
          <p className="mt-1 text-sm text-muted">Your QR codes stop working as soon as the refund goes through.</p>
          <fieldset className="mt-4 space-y-2">
            <legend className="text-sm font-semibold">Why are you asking for a refund?</legend>
            {REFUND_REASONS.map((r) => (
              <label key={r} className="flex items-center gap-2 text-sm">
                <input type="radio" name="reason" checked={reason === r} onChange={() => setReason(r)} />
                {r}
              </label>
            ))}
          </fieldset>
          <div className="mt-4 flex gap-3">
            <Button variant="ghost" className="flex-1" onClick={() => setRefundOpen(false)}>
              Keep my tickets
            </Button>
            <Button
              className="flex-1"
              disabled={!quote.allowed || refunding}
              onClick={async () => {
                setRefunding(true);
                try {
                  await api(`/api/v1/orders/${id}/refund`, { method: "POST", body: JSON.stringify({ reason }) });
                  toast.success("Refund approved. Your QR codes no longer work.");
                  setRefundOpen(false);
                  setAttempt((n) => n + 1);
                } catch (e) {
                  toast.error((e as Error).message);
                } finally {
                  setRefunding(false);
                }
              }}
            >
              Confirm refund
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
