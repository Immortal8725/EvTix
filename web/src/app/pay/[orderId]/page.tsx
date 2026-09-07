"use client";

import { Suspense, useEffect, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { Button } from "@/components/ui";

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
  const [busy, setBusy] = useState(false);
  const [live, setLive] = useState(false);
  const [hint, setHint] = useState("");
  const label = LABELS[method] || "Peach Payments";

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

  async function finish(success: boolean) {
    setBusy(true);
    try {
      await api("/api/v1/payments/demo/complete", {
        method: "POST",
        body: JSON.stringify({ orderId, success, reason: success ? null : "Buyer cancelled" }),
      });
      if (success) {
        toast.success("Paid. Ticket is on WhatsApp.");
        router.push(`/orders/${orderId}`);
      } else {
        toast.error("Payment failed. Tickets released.");
        router.push("/");
      }
    } catch (e) {
      const message = (e as Error).message;
      setLive(message.toLowerCase().includes("webhook") || message.toLowerCase().includes("live"));
      setHint(message);
      toast.error(message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-md space-y-5">
      <div className="card p-6 text-center">
        <p className="text-xs uppercase tracking-[0.28em] text-gold">{label}</p>
        <h1 className="mt-3 font-display text-4xl">{pendingStk ? "Check your phone" : live ? "Waiting on the bank" : "Confirm payment"}</h1>
        <p className="mt-3 text-sm text-paper/65">
          {pendingStk
            ? "Enter your M-Pesa PIN on the STK prompt. This page waits for the Daraja callback."
            : "ZAR goes to Peach (card, Capitec Pay, 1Voucher). NGN to Paystack. KES to M-Pesa. Each rail has its own signed webhook. Without merchant keys this sandbox still completes the order."}
        </p>
        {hint && <p className="mt-2 text-xs text-ember">{hint}</p>}
        {!pendingStk && (
          <div className="mt-6 flex flex-col gap-3">
            <Button disabled={busy} onClick={() => finish(true)}>
              {live ? "Waiting for webhook" : "Pay in sandbox"}
            </Button>
            <Button variant="ghost" disabled={busy} onClick={() => finish(false)}>
              Cancel
            </Button>
          </div>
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
