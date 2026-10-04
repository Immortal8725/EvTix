"use client";

import { Suspense, useEffect } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { api } from "@/lib/api";

const LABELS: Record<string, string> = {
  card: "Peach Payments · card",
  snapscan: "Peach · SnapScan",
  capitec: "Peach · Capitec Pay",
  voucher: "Peach · 1Voucher",
  eft: "Peach · Instant EFT",
  payjustnow: "Peach · PayJustNow",
  paystack: "Paystack Nigeria",
  mpesa: "M-Pesa Daraja STK Push",
};

function PayInner() {
  const { orderId } = useParams<{ orderId: string }>();
  const method = useSearchParams().get("method") || "eft";
  const pendingStk = useSearchParams().get("pending") === "1";
  const router = useRouter();
  const label = LABELS[method] || "Card payment";

  useEffect(() => {
    if (!pendingStk) return;
    const i = setInterval(async () => {
      try {
        const o = await api<{ status: string }>(`/api/v1/orders/${orderId}`);
        if (o.status === "paid") {
          toast.success("M-Pesa paid. Ticket is on WhatsApp.");
          router.push(`/orders/${orderId}`);
        }
        if (o.status === "failed" || o.status === "expired") {
          toast.error("Payment did not land.");
          router.push("/");
        }
      } catch {
        /* keep polling */
      }
    }, 3000);
    return () => clearInterval(i);
  }, [orderId, pendingStk, router]);

  return (
    <div className="mx-auto max-w-md space-y-5">
      <div className="card p-6 text-center">
        <p className="text-xs uppercase tracking-[0.28em] text-gold">{label}</p>
        <h1 className="mt-3 font-display text-4xl">{pendingStk ? "Check your phone" : "Payment is not live"}</h1>
        <p className="mt-3 text-sm text-paper/65">
          {pendingStk
            ? "Enter your M-Pesa PIN on the STK prompt. This page only waits for the Daraja callback. It cannot mark the order paid."
            : "EvTix is not connected to a bank or card provider for this order. Nothing here can mark it paid. When Peach, Paystack, or M-Pesa is connected, they confirm the money with a signed webhook."}
        </p>
        {!pendingStk && (
          <Link
            href={`/orders/${orderId}`}
            className="mt-6 inline-flex rounded-full bg-gold px-5 py-2.5 text-sm font-semibold text-ink"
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
