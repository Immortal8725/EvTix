"use client";

import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { Button } from "@/components/ui";

export default function ResalePayPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function finish(success: boolean) {
    setBusy(true);
    try {
      const r = await api<{ status: string; newTicketId?: string }>("/api/v1/payments/mock/complete", {
        method: "POST",
        body: JSON.stringify({ listingId: id, success }),
      });
      if (success) {
        toast.success("Ticket transferred. Old QR is dead.");
        router.push(r.newTicketId ? `/tickets/${r.newTicketId}` : "/tickets");
      } else {
        toast.error("Payment failed. Listing is back up.");
        router.push(`/resale/${id}`);
      }
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-md">
      <div className="card space-y-4 p-6 text-center">
        <p className="text-xs uppercase tracking-[0.2em] text-gold">Mock Ozow · resale</p>
        <h1 className="font-display text-4xl">Pay the seller</h1>
        <p className="text-sm text-paper/65">
          On success the original HMAC seed is rotated so the seller’s screenshot is worthless. You get a new booking reference.
        </p>
        <Button disabled={busy} onClick={() => finish(true)}>
          Simulate successful pay
        </Button>
        <Button variant="ghost" disabled={busy} onClick={() => finish(false)}>
          Simulate failure
        </Button>
      </div>
    </div>
  );
}
