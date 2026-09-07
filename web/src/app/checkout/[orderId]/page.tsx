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
  event: { title: string; venueName: string; startDateTime: string };
  items: { name: string; quantity: number; totalPrice: number }[];
};

const METHODS = [
  { id: "card", label: "Card (Peach)", note: "Visa / Mastercard" },
  { id: "eft", label: "Instant EFT (Peach)", note: "Pay from your bank app" },
  { id: "capitec", label: "Capitec Pay", note: "Remote PIN · Peach" },
  { id: "snapscan", label: "SnapScan", note: "Scan to pay · Peach" },
  { id: "voucher", label: "1Voucher", note: "Shoprite / Checkers / usave · Peach" },
  { id: "payjustnow", label: "PayJustNow", note: "BNPL · Peach" },
  { id: "paystack", label: "Paystack", note: "Nigeria card / transfer" },
  { id: "mpesa", label: "M-Pesa", note: "Kenya Lipa Na M-Pesa STK Push" },
];

export default function CheckoutPage() {
  const { orderId } = useParams<{ orderId: string }>();
  const router = useRouter();
  const [order, setOrder] = useState<Order | null>(null);
  const [method, setMethod] = useState("eft");
  const [left, setLeft] = useState(0);
  const [promo, setPromo] = useState("BRAAM20");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<Order>(`/api/v1/orders/${orderId}`)
      .then((o) => {
        setOrder(o);
        setLeft(o.secondsLeft);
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

  return (
    <div className="mx-auto grid max-w-3xl gap-6 md:grid-cols-2">
      <div className="card p-5">
        <p className="text-xs uppercase tracking-[0.2em] text-gold">Tickets held</p>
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
        <p className={`mt-4 font-display text-3xl ${left < 60 ? "text-ember" : "text-gold"}`}>
          {mm}:{ss}
        </p>
        <p className="text-xs text-paper/50">Hold expires. After that these tickets go back on sale — or to the waitlist.</p>
        {order.cpaQuote && <p className="mt-2 text-xs text-paper/45">{order.cpaQuote.policy}</p>}
      </div>
      <div className="card space-y-3 p-5">
        <h2 className="font-display text-2xl">Pay the South African way</h2>
        {METHODS.map((m) => (
          <label key={m.id} className={`flex cursor-pointer items-center justify-between rounded-2xl border p-3 ${method === m.id ? "border-gold" : "border-[var(--line)]"}`}>
            <span>
              <span className="block font-semibold">{m.label}</span>
              <span className="text-xs text-paper/50">{m.note}</span>
            </span>
            <input type="radio" checked={method === m.id} onChange={() => setMethod(m.id)} />
          </label>
        ))}
        <Button
          className="w-full"
          disabled={left <= 0}
          onClick={async () => {
            try {
              const r = await api<{ checkoutUrl: string; live?: boolean }>(`/api/v1/orders/${orderId}/pay`, {
                method: "POST",
                body: JSON.stringify({ paymentMethod: method }),
              });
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
          Continue to {METHODS.find((m) => m.id === method)?.label}
        </Button>
      </div>
    </div>
  );
}
