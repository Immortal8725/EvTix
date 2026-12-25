"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api, zar, when } from "@/lib/api";
import { Button } from "@/components/ui";
import { Banner } from "@/components/banner";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import type { ResaleListing } from "@/lib/server";
import { heldMinutesLeft } from "@/lib/resale";

export default function ResaleBuyPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [listing, setListing] = useState<ResaleListing | null>(null);

  useEffect(() => {
    api<ResaleListing>(`/api/v1/resale/${id}`).then(setListing).catch((e) => toast.error(e.message));
  }, [id]);

  if (!listing) return <p className="py-10 text-center text-sm text-muted">Loading listing…</p>;

  return (
    <div className="-mx-4 -mt-6 w-auto max-w-lg md:mx-auto">
      <div className="flex min-h-12 items-center gap-2 border-b border-line px-2">
        <Link href="/resale" aria-label="Back to Marketplace" className="inline-flex size-11 items-center justify-center rounded-full hover:bg-input"><ChevronLeft className="size-6" aria-hidden="true" /></Link>
        <p className="text-base font-semibold text-paper">Official resale</p>
      </div>
      <div className="flex items-center gap-3 px-4 py-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-gold p-0.5" aria-hidden="true">
          <span className="flex size-full items-center justify-center rounded-full border-2 border-[var(--bg)] bg-input text-xs font-semibold text-paper">{listing.event.title.trim().charAt(0).toUpperCase()}</span>
        </span>
        <div className="min-w-0">
          <h1 className="truncate text-sm font-semibold text-paper">{listing.event.title}</h1>
          <p className="truncate text-xs text-muted">{listing.ticketType} · {listing.event.venueName}</p>
        </div>
      </div>
      <div className="relative aspect-[4/5] overflow-hidden bg-input">
        <Banner src={listing.event.bannerImageUrl} title={listing.event.title} className="h-full" size="hero" />
        <span className="absolute bottom-3 left-3 rounded-full bg-action px-3 py-1 text-sm font-semibold text-action-fg">{zar(listing.askingPrice)}</span>
      </div>
      <div className="space-y-3 px-4 pt-3">
      <p className="text-sm text-muted">
        {listing.ticketType} · {when(listing.event.startDateTime)} · {listing.event.venueName}
      </p>
      <div className="space-y-2 rounded-2xl border border-line bg-card p-4">
        <div className="flex justify-between">
          <span>Asking</span>
          <span className="text-gold">{zar(listing.askingPrice)}</span>
        </div>
        <div className="flex justify-between text-sm text-paper/70">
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
    </div>
  );
}
