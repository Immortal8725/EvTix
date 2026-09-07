"use client";

import { Suspense, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { Button } from "@/components/ui";

const LABELS: Record<string, string> = {
  card: "PayFast sandbox",
  snapscan: "SnapScan merchant",
  capitec: "Capitec Pay",
  voucher: "1Voucher till",
  eft: "Ozow Instant EFT",
  payjustnow: "PayJustNow BNPL",
  paystack: "Paystack Nigeria",
  mpesa: "M-Pesa Kenya",
};

function PayInner() {
  const { orderId } = useParams<{ orderId: string }>();
  const method = useSearchParams().get("method") || "eft";
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const label = LABELS[method] || "Ozow Instant EFT";

  async function finish(success: boolean) {
    setBusy(true);
    try {
      await api("/api/v1/payments/mock/complete", {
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
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-md space-y-5">
      <div className="card p-6 text-center">
        <p className="text-xs uppercase tracking-[0.2em] text-gold">Mock {label}</p>
        <h1 className="mt-3 font-display text-4xl">Confirm payment</h1>
        <p className="mt-3 text-sm text-paper/65">
          Live SA rails (PayFast, Ozow, Capitec Pay, SnapScan, 1Voucher) plug into the same webhook. This sandbox lets you sell tickets today without merchant keys.
        </p>
        <div className="mt-6 flex flex-col gap-3">
          <Button disabled={busy} onClick={() => finish(true)}>
            Simulate successful pay
          </Button>
          <Button variant="ghost" disabled={busy} onClick={() => finish(false)}>
            Simulate failure
          </Button>
        </div>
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
