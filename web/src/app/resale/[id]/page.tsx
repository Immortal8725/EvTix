"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api, zar, when } from "@/lib/api";
import { Button } from "@/components/ui";
import type { ResaleListing } from "@/lib/server";
import { heldMinutesLeft } from "@/lib/resale";

export default function ResaleBuyPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [listing, setListing] = useState<ResaleListing | null>(null);

  useEffect(() => {
    api<ResaleListing>(`/api/v1/resale/${id}`).then(setListing).catch((e) => toast.error(e.message));
  }, [id]);

  if (!listing) return <p>Loading listing…</p>;

  return (
    <div className="mx-auto max-w-lg space-y-5">
      <p className="text-xs uppercase tracking-[0.2em] text-gold">Official resale</p>
      <h1 className="font-display text-4xl">{listing.event.title}</h1>
      <p className="text-paper/65">
        {listing.ticketType} · {when(listing.event.startDateTime)} · {listing.event.venueName}
      </p>
      <div className="card space-y-2 p-5">
        <div className="flex justify-between">
          <span>Asking</span>
          <span className="text-gold">{zar(listing.askingPrice)}</span>
        </div>
        <div className="flex justify-between text-sm text-paper/55">
          <span>Face value</span>
          <span>{zar(listing.faceValue)}</span>
        </div>
        <p className="text-sm text-paper/70">
          Capped at {zar(listing.maxAsk)}. When the sale clears through the event rails, the seller’s code dies and you get a new one. The gate rejects the old code. This page cannot mark the sale paid.
        </p>
        {heldMinutesLeft((listing as ResaleListing & { reservedUntil?: string }).reservedUntil) > 0 && (
          <p role="status" className="text-sm text-gold">
            Held for the next person on the waiting list for about {heldMinutesLeft((listing as ResaleListing & { reservedUntil?: string }).reservedUntil)} more minute(s).
          </p>
        )}
        <Button className="w-full" onClick={() => router.push(`/pay/resale/${id}`)}>
          Continue to payment
        </Button>
      </div>
    </div>
  );
}
