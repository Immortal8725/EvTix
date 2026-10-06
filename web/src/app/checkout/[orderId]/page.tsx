"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api, getReferral, zar, when } from "@/lib/api";
import { Button, Field, Input } from "@/components/ui";

type Order = {
  id: string;
  status: string;
  subtotal: number;
  platformFee: number;
  discountAmount?: number;
  creditApplied?: number;
  rightsLevy?: number;
  addonsTotal?: number;
  currency?: string;
  cpaQuote?: { band: string; policy: string };
  total: number;
  holdExpiresAt: string;
  secondsLeft: number;
  free?: boolean;
  rails?: string[];
  channel?: string;
  doorTender?: string;
  event: { title: string; venueName: string; startDateTime: string; country?: string };
  items: { name: string; quantity: number; totalPrice: number }[];
};

const METHODS = [
  { id: "card", label: "Card", note: "Visa / Mastercard · Peach" },
  { id: "capitec", label: "Capitec Pay", note: "Remote PIN · Peach" },
  { id: "eft", label: "Instant EFT", note: "Pay from your bank app · Peach" },
  { id: "snapscan", label: "SnapScan", note: "Scan to pay · Peach" },
  { id: "voucher", label: "1Voucher", note: "Shoprite / Checkers / usave · Peach" },
  { id: "paystack", label: "Paystack", note: "Nigeria card / transfer" },
  { id: "mpesa", label: "M-Pesa", note: "Kenya STK push" },
];

const RAILS: Record<string, string[]> = {
  ZA: ["card", "capitec", "eft", "snapscan", "voucher"],
  NG: ["paystack"],
  KE: ["mpesa"],
};

export default function CheckoutPage() {
  const { orderId } = useParams<{ orderId: string }>();
  const router = useRouter();
  const [order, setOrder] = useState<Order | null>(null);
  const [method, setMethod] = useState("");
  const [left, setLeft] = useState(0);
  const [promo, setPromo] = useState("BRAAM20");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<Order>(`/api/v1/orders/${orderId}`)
      .then((o) => {
        setOrder(o);
        setLeft(o.secondsLeft);
        const country = o.event.country || "ZA";
        const offered = o.rails?.length ? o.rails : RAILS[country] || RAILS.ZA;
        setMethod(offered[0] || "");
      })
      .catch((e) => toast.error(e.message));
    const ref = getReferral();
    if (ref) {
      api(`/api/v1/orders/${orderId}/referral`, {
        method: "POST",
        body: JSON.stringify({ code: ref }),
      }).catch(() => undefined);
    }
  }, [orderId]);

  useEffect(() => {
    const t = setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(t);
  }, []);

  if (!order) return <p>Loading checkout…</p>;

  const mm = String(Math.floor(left / 60)).padStart(2, "0");
  const ss = String(left % 60).padStart(2, "0");
  const country = order.event.country || "ZA";
  const railIds = order.rails?.length ? order.rails : RAILS[country] || RAILS.ZA;
  const offered = METHODS.filter((m) => railIds.includes(m.id));

  return (
    <div className="mx-auto grid max-w-md gap-6 md:max-w-3xl md:grid-cols-2">
      <div className="ticket-foil p-5">
        <p className="text-xs uppercase tracking-[0.28em] text-gold">Tickets held</p>
        {order.channel === "door" && (
          <p className="mt-2 text-sm text-paper/75">
            Door card sale. This uses the event rails and does not record cash. It stays unpaid until the provider webhook.
          </p>
        )}
        <h1 className="mt-2 font-display text-3xl">{order.event.title}</h1>
        <p className="text-sm text-paper/60">
          {when(order.event.startDateTime)} · {order.event.venueName}
        </p>
        <div className="mt-4 space-y-2 text-sm">
          {order.items.map((i, idx) => (
            <div key={idx} className="flex justify-between">
              <span>
                {i.quantity} × {i.name}
              </span>
              <span>{zar(i.totalPrice)}</span>
            </div>
          ))}
          <div className="flex justify-between text-paper/60">
            <span>Fee</span>
            <span>{zar(order.platformFee)}</span>
          </div>
          {Number(order.discountAmount) > 0 && (
            <div className="flex justify-between text-[#9ee0b8]">
              <span>Promo</span>
              <span>−{zar(order.discountAmount)}</span>
            </div>
          )}
          {Number(order.creditApplied) > 0 && (
            <div className="flex justify-between text-[#9ee0b8]">
              <span>Referral credit</span>
              <span>−{zar(order.creditApplied)}</span>
            </div>
          )}
          {Number(order.rightsLevy) > 0 && (
            <div className="flex justify-between text-paper/60">
              <span>SAMRO / SAMPRA</span>
              <span>{zar(order.rightsLevy)}</span>
            </div>
          )}
          {Number(order.addonsTotal) > 0 && (
            <div className="flex justify-between text-paper/60">
              <span>Bar tab</span>
              <span>{zar(order.addonsTotal)}</span>
            </div>
          )}
          <div className="flex justify-between font-semibold">
            <span>Total</span>
            <span>{zar(order.total)}</span>
          </div>
        </div>
        <div className="mt-4 space-y-2">
          <Field label="Promo code">
            <div className="flex gap-2">
              <Input value={promo} onChange={(e) => setPromo(e.target.value)} />
              <Button
                variant="ghost"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    const r = await api<Order & { discount: number; total: number }>(`/api/v1/orders/${orderId}/promo`, {
                      method: "POST",
                      body: JSON.stringify({ code: promo }),
                    });
                    setOrder(await api<Order>(`/api/v1/orders/${orderId}`));
                    toast.success(`Saved ${zar(r.discount)}`);
                  } catch (e) {
                    toast.error((e as Error).message);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                Apply
              </Button>
            </div>
          </Field>
          <button
            className="text-xs text-gold underline"
            onClick={async () => {
              try {
                await api(`/api/v1/orders/${orderId}/credit`, { method: "POST" });
                setOrder(await api<Order>(`/api/v1/orders/${orderId}`));
                toast.success("Referral credit applied");
              } catch (e) {
                toast.error((e as Error).message);
              }
            }}
          >
            Use my referral wallet
          </button>
        </div>
        <p className={`mt-4 font-display text-4xl tracking-[0.08em] ${left < 60 ? "text-warning" : "text-gold"}`}>
          {left < 60 ? "⏱ " : ""}{mm}:{ss}
        </p>
        <p className="text-xs text-paper/50">Hold expires. After that these tickets go back on sale — or to the waitlist.</p>
        {order.cpaQuote && <p className="mt-2 text-xs text-paper/70">{order.cpaQuote.policy}</p>}
      </div>
      <div className="card space-y-3 p-5 shadow-[0_0_40px_rgba(212,175,55,0.08)]">
        {order.free || Number(order.total) === 0 ? (
          <>
            <h2 className="font-display text-2xl">Free claim</h2>
            <p className="text-sm text-paper/70">These tickets are free. Claiming them does not take a payment.</p>
            <Button
              className="w-full"
              disabled={left <= 0 || busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await api(`/api/v1/orders/${orderId}/claim`, { method: "POST" });
                  toast.success("Tickets claimed");
                  router.push(`/orders/${orderId}`);
                } catch (e) {
                  toast.error((e as Error).message);
                } finally {
                  setBusy(false);
                }
              }}
            >
              Claim tickets
            </Button>
          </>
        ) : (
          <>
            <h2 className="font-display text-2xl">
              {order.event.country === "NG" ? "Pay in naira" : order.event.country === "KE" ? "Pay with M-Pesa" : "Pay in rand"}
            </h2>
            {offered.map((m) => (
              <label key={m.id} className={`flex cursor-pointer items-center justify-between rounded-2xl border p-3 ${method === m.id ? "border-gold bg-gold/10 shadow-[0_0_18px_rgba(212,175,55,0.18)]" : "border-[rgba(212,175,55,0.28)]"}`}>
                <span>
                  <span className="block font-semibold">{m.label}</span>
                  <span className="text-xs text-paper/70">{m.note}</span>
                </span>
                <input type="radio" checked={method === m.id} onChange={() => setMethod(m.id)} />
              </label>
            ))}
            <Button
              className="w-full"
              disabled={left <= 0 || !method}
              onClick={async () => {
                try {
                  const r = await api<{ checkoutUrl?: string; configured?: boolean; paid?: boolean; message?: string }>(
                    `/api/v1/orders/${orderId}/pay`,
                    {
                      method: "POST",
                      body: JSON.stringify({ paymentMethod: method }),
                    },
                  );
                  if (r.configured === false) {
                    toast.error(r.message || "Payment is not configured");
                    router.push(r.checkoutUrl || `/pay/${orderId}?unconfigured=1`);
                    return;
                  }
                  if (r.checkoutUrl?.startsWith("http")) {
                    window.location.href = r.checkoutUrl;
                    return;
                  }
                  router.push(r.checkoutUrl || `/pay/${orderId}?method=${method}`);
                } catch (e) {
                  toast.error((e as Error).message);
                }
              }}
            >
              Continue to {offered.find((m) => m.id === method)?.label}
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
