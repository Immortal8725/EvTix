"use client";

import { useParams, useRouter } from "next/navigation";
import { detectWallets, walletIds, WALLET_METHODS, withWallets } from "@/lib/wallet-pay";
import { useEffect, useState } from "react";
import { UTM_KEY } from "@/lib/growth";
import { LoadError, Skeleton } from "@/components/states";
import { toast } from "sonner";
import { api, getReferral, zar, when } from "@/lib/api";
import { Button, Field, Input } from "@/components/ui";
import { CheckoutQuestions } from "@/components/checkout-questions";

import { InsuranceAddon } from "@/components/insurance-addon";
import { ShuttleAddon } from "@/components/shuttle-addon";
import { RideLinks } from "@/components/ride-links";
import { useT } from "@/lib/i18n";

type Order = {
  id: string;
  status: string;
  subtotal: number;
  platformFee: number;
  discountAmount?: number;
  saleSavings?: number;
  discountSource?: string;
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
  event: { id?: string; title: string; venueName: string; startDateTime: string; country?: string };
  items: { name: string; quantity: number; totalPrice: number }[];
};

const METHODS = [
  ...WALLET_METHODS,
  { id: "capitec", label: "Capitec Pay", note: "Approve in your Capitec app. No card needed." },
  { id: "payshap", label: "PayShap", note: "Instant from your bank app with your cellphone number" },
  { id: "eft", label: "Instant EFT (Ozow)", note: "Pay from any SA bank app through Ozow. No card needed." },
  { id: "card", label: "Card", note: "Visa / Mastercard" },
  { id: "snapscan", label: "SnapScan", note: "Scan to pay · Peach" },
  { id: "payfast", label: "PayFast", note: "Card, Instant EFT, SnapScan and more on PayFast" },
  { id: "voucher", label: "1Voucher", note: "Shoprite / Checkers / usave · Peach" },
  { id: "cash", label: "Cash at a shop", note: "Get a reference and pay cash at a till within 48 hours" },
  { id: "bnpl", label: "Pay later", note: "Split into 4 interest-free payments (orders of R300+)" },
];

// Buyer checkout is South Africa only. The server still supports other rails, but they are not offered here.
const RAILS: Record<string, string[]> = {
  ZA: ["capitec", "payshap", "eft", "card", "snapscan", "voucher"],
};

export default function CheckoutPage() {
  const { t } = useT();
  const { orderId } = useParams<{ orderId: string }>();
  const router = useRouter();
  const [order, setOrder] = useState<Order | null>(null);
  const [method, setMethod] = useState("");
  const [wallets, setWallets] = useState<string[]>([]);
  const [remind, setRemind] = useState("");
  useEffect(() => setWallets(walletIds(detectWallets(window, navigator.userAgent))), []);
  const [left, setLeft] = useState(0);
  const [promo, setPromo] = useState("");
  const [promoNote, setPromoNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [answered, setAnswered] = useState(false);

  useEffect(() => {
    api<Order>(`/api/v1/orders/${orderId}`)
      .then((o) => {
        setOrder(o);
        setLeft(o.secondsLeft);
        const country = o.event.country || "ZA";
        const offered = o.rails?.length ? o.rails : RAILS[country] || RAILS.ZA;
        setMethod(offered[0] || "");
      })
      .catch((e) => setLoadError((e as Error).message));
    try {
      const utm = sessionStorage.getItem(UTM_KEY);
      if (utm) api(`/api/v1/orders/${orderId}/source`, { method: "PUT", body: utm }).catch(() => undefined);
    } catch {
      /* storage blocked */
    }
    const ref = getReferral();
    if (ref) {
      api(`/api/v1/orders/${orderId}/referral`, {
        method: "POST",
        body: JSON.stringify({ code: ref }),
      }).catch(() => undefined);
    }
  }, [orderId, attempt]);

  useEffect(() => {
    const t = setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(t);
  }, []);

  if (!order && loadError)
    return (
      <LoadError
        title="We couldn't open checkout"
        message={`${loadError}. Your tickets stay held until the timer runs out.`}
        onRetry={() => {
          setLoadError("");
          setAttempt((n) => n + 1);
        }}
      />
    );
  if (!order) return <Skeleton lines={5} label={t("checkout.opening")} />;

  const mm = String(Math.floor(left / 60)).padStart(2, "0");
  const ss = String(left % 60).padStart(2, "0");
  const country = order.event.country || "ZA";
  const railIds = withWallets(order.rails?.length ? order.rails : RAILS[country] || RAILS.ZA, country === "ZA" ? wallets : []);
  const offered = railIds.map((id) => METHODS.find((m) => m.id === id)).filter((m): m is (typeof METHODS)[number] => Boolean(m));

  return (
    <div className="mx-auto grid max-w-3xl gap-6 md:grid-cols-2">
      <CheckoutQuestions orderId={orderId} onReady={setAnswered} />
      <div className="card p-5">
        <p className="text-xs uppercase tracking-[0.2em] text-gold">{t("checkout.held")}</p>
        {order.channel === "door" && (
          <p className="mt-2 text-sm text-paper/75">
            Door card sale. This uses the event rails and does not record cash. It stays unpaid until the card is approved.
          </p>
        )}
        <h1 className="mt-2 font-display text-3xl">{order.event.title}</h1>
        <p className="text-sm text-paper/70">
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
          <div className="flex justify-between text-paper/70">
            <span>Booking fee (included in the total below)</span>
            <span>{zar(order.platformFee)}</span>
          </div>
          {order.discountSource === "sale" && Number(order.saleSavings) > 0 && (
            <div className="flex justify-between text-success" data-testid="sale-savings">
              <span>Sale price (already in the ticket price)</span>
              <span>You save {zar(order.saleSavings)}</span>
            </div>
          )}
          {Number(order.discountAmount) > 0 && (
            <div className="flex justify-between text-success">
              <span>Promo{order.discountSource === "promo" && Number(order.saleSavings) > 0 ? " (instead of the sale)" : ""}</span>
              <span>−{zar(order.discountAmount)}</span>
            </div>
          )}
          {Number(order.creditApplied) > 0 && (
            <div className="flex justify-between text-success">
              <span>Referral credit</span>
              <span>−{zar(order.creditApplied)}</span>
            </div>
          )}
          {Number(order.rightsLevy) > 0 && (
            <div className="flex justify-between text-paper/70">
              <span>SAMRO / SAMPRA</span>
              <span>{zar(order.rightsLevy)}</span>
            </div>
          )}
          {Number(order.addonsTotal) > 0 && (
            <div className="flex justify-between text-paper/70">
              <span>Bar tab</span>
              <span>{zar(order.addonsTotal)}</span>
            </div>
          )}
          <div className="flex justify-between font-semibold">
            <span>{t("checkout.total")}</span>
            <span>{zar(order.total)}</span>
          </div>
        </div>
        <div className="mt-4 space-y-2">
          {Number(order.total) > 0 && (
            <InsuranceAddon orderId={String(orderId)} onChange={async () => setOrder(await api<Order>(`/api/v1/orders/${orderId}`))} />
          )}
          {order.event.id && (
            <ShuttleAddon orderId={String(orderId)} eventId={order.event.id} onChange={async () => setOrder(await api<Order>(`/api/v1/orders/${orderId}`))} />
          )}
          {order.event.id && <RideLinks eventId={order.event.id} />}
          {Number(order.saleSavings) > 0 && (
            <p className="text-xs text-paper/70">Got a promo code too? We compare it with the sale and give you whichever saves more. The bigger discount wins.</p>
          )}
          <Field label={t("checkout.promo")}>
            <div className="flex gap-2">
              <Input value={promo} onChange={(e) => setPromo(e.target.value)} />
              <Button
                variant="ghost"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    const r = await api<Order & { discount: number; total: number; applied?: boolean; message?: string }>(
                      `/api/v1/orders/${orderId}/promo`,
                      { method: "POST", body: JSON.stringify({ code: promo }) },
                    );
                    setOrder(await api<Order>(`/api/v1/orders/${orderId}`));
                    setPromoNote(r.message || "");
                    if (r.applied === false) toast.message("You already have the better deal");
                    else toast.success(`Saved ${zar(r.discount)}`);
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
          {promoNote && <p className="text-sm text-success" data-testid="promo-note">{promoNote}</p>}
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
        <p className={`mt-4 font-display text-3xl ${left < 60 ? "text-gold-2" : "text-gold"}`}>
          {left < 60 ? "⏱ " : ""}{mm}:{ss}
        </p>
        <p className="text-xs text-paper/70">{t("checkout.holdNote")}</p>
        {order.cpaQuote && <p className="mt-2 text-xs text-paper/70">{order.cpaQuote.policy}</p>}
      </div>
      <div className="card space-y-3 p-5">
        {order.free || Number(order.total) === 0 ? (
          <>
            <h2 className="font-display text-2xl">{t("checkout.freeTitle")}</h2>
            <p className="text-sm text-paper/70">{t("checkout.freeBody")}</p>
            <Button
              className="w-full"
              disabled={left <= 0 || busy || !answered}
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
              {order.event.country === "NG" ? "Pay in naira" : order.event.country === "KE" ? "Pay with M-Pesa" : t("checkout.payRand")}
            </h2>
            {offered.map((m) => (
              <label key={m.id} className={`flex cursor-pointer items-center justify-between rounded-2xl border p-3 ${method === m.id ? "border-gold" : "border-[var(--line)]"}`}>
                <span>
                  <span className="block font-semibold">
                    {m.label}
                    {m.id === offered[0]?.id && <span className="ml-2 rounded-full bg-moss/20 px-2 py-0.5 text-xs text-moss">{t("checkout.recommended")}</span>}
                  </span>
                  <span className="text-xs text-paper/70">{m.note}</span>
                </span>
                <input type="radio" name="pay-method" checked={method === m.id} onChange={() => setMethod(m.id)} aria-label={m.label} />
              </label>
            ))}
            <label className="flex items-start gap-2 text-xs text-paper/70" data-testid="cart-reminder">
              <input
                type="checkbox"
                checked={!!remind}
                onChange={async (e) => {
                  const on = e.target.checked;
                  setRemind(on ? "whatsapp" : "");
                  await api(`/api/v1/orders/${orderId}/reminder`, { method: "POST", body: JSON.stringify({ on, channel: "whatsapp" }) }).catch(() => undefined);
                }}
              />
              <span>If my time runs out, send me one WhatsApp reminder with a link back to these tickets. Optional. Reply STOP to stop.</span>
            </label>
            <Button
              className="w-full"
              disabled={left <= 0 || !method || !answered}
              onClick={async () => {
                try {
                  const r = await api<{ checkoutUrl?: string; configured?: boolean; paid?: boolean; message?: string; cashVoucher?: unknown }>(
                    `/api/v1/orders/${orderId}/pay`,
                    {
                      method: "POST",
                      body: JSON.stringify({ paymentMethod: method }),
                    },
                  );
                  if (r.configured === false) {
                    toast.error(r.message || "Online payment is not switched on for this event yet");
                    router.push(r.checkoutUrl || `/pay/${orderId}?unconfigured=1`);
                    return;
                  }
                  if (r.cashVoucher) sessionStorage.setItem(`azx.cash.${orderId}`, JSON.stringify(r.cashVoucher));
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
