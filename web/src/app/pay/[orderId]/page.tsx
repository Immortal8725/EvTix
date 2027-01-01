"use client";

import { Suspense, useEffect } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { PaymentPreferenceCard } from "@/components/payment-preference";

const LABELS: Record<string, string> = {
  card: "Peach Payments · card",
  snapscan: "Peach · SnapScan",
  payfast: "PayFast",
  capitec: "Peach · Capitec Pay",
  voucher: "Peach · 1Voucher",
  eft: "Peach · Instant EFT",
  paystack: "Paystack Nigeria",
  mpesa: "M-Pesa STK push",
  cash: "Cash at a shop",
  bnpl: "Pay later",
};

function PayInner() {
  const { orderId } = useParams<{ orderId: string }>();
  const params = useSearchParams();
  const method = params.get("method") || "";
  const pendingStk = params.get("pending") === "1";
  const returned = params.get("failed") === "1" || params.get("cancelled") === "1";
  const router = useRouter();
  const label = LABELS[method] || "Payment";
  const cash = method === "cash" && typeof window !== "undefined"
    ? (JSON.parse(sessionStorage.getItem(`azx.cash.${orderId}`) || "null") as { reference: string; barcode: string; expiresAt: string; instructions: string } | null)
    : null;

  useEffect(() => {
    if (!pendingStk) return;
    const i = setInterval(async () => {
      try {
        const o = await api<{ status: string }>(`/api/v1/orders/${orderId}`);
        if (o.status === "paid") {
          toast.success("Paid. Your ticket is ready.");
          router.push(`/orders/${orderId}`);
        }
        if (o.status === "failed" || o.status === "expired") {
          toast.error("Payment did not land.");
          router.push(`/orders/${orderId}`);
        }
      } catch {
        /* keep polling */
      }
    }, 3000);
    return () => clearInterval(i);
  }, [orderId, pendingStk, router]);

  if (returned) {
    return (
      <div className="mx-auto max-w-md space-y-5">
        <div className="card p-6 text-center">
          <p className="text-xs uppercase tracking-[0.28em] text-gold">{label}</p>
          <h1 className="mt-3 font-display text-4xl">
            {params.get("cancelled") === "1" ? "Payment cancelled" : "Payment did not go through"}
          </h1>
          <p className="mt-3 text-sm text-paper/70">
            No tickets were issued for this attempt. You can try again from your order while it is still held.
          </p>
          <Link
            href={`/orders/${orderId}`}
            className="mt-6 inline-flex rounded-full bg-action px-5 py-2.5 text-sm font-semibold text-action-fg"
          >
            Back to the order
          </Link>
        </div>
        <PaymentPreferenceCard orderId={orderId} force />
      </div>
    );
  }

  if (cash) {
    return (
      <div className="mx-auto max-w-md space-y-5">
        <div className="card p-6 text-center">
          <p className="text-xs uppercase tracking-[0.28em] text-gold">{label}</p>
          <h1 className="mt-3 font-display text-4xl">Pay at the till</h1>
          <p className="mt-4 font-mono text-3xl tracking-widest">{cash.reference}</p>
          <p className="mt-1 font-mono text-xs text-paper/70">{cash.barcode}</p>
          <p className="mt-4 text-sm text-paper/70">{cash.instructions}</p>
          <p className="mt-2 text-xs text-paper/70">Pay before {new Date(cash.expiresAt).toLocaleString("en-ZA")}. Your ticket appears here once the shop confirms.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md space-y-5">
      <div className="card p-6 text-center">
        <p className="text-xs uppercase tracking-[0.28em] text-gold">{label}</p>
        <h1 className="mt-3 font-display text-4xl">{pendingStk ? "Check your phone" : "Online payment is not switched on yet"}</h1>
        <p className="mt-3 text-sm text-paper/70">
          {pendingStk
            ? "Enter your M-Pesa PIN on the STK prompt. We will confirm here as soon as the payment goes through."
            : "Online payment is not switched on for this event yet. Your order stays unpaid until the payment provider confirms it."}
        </p>
        {!pendingStk && (
          <Link
            href={`/orders/${orderId}`}
            className="mt-6 inline-flex rounded-full bg-action px-5 py-2.5 text-sm font-semibold text-action-fg"
          >
            Back to the order
          </Link>
        )}
      </div>
    </div>
  );
}

export default function PayPage() {
  return (
    <Suspense fallback={<p>Opening payment…</p>}>
      <PayInner />
    </Suspense>
  );
}
