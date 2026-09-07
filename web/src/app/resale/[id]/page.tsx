"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api, getToken, zar, when } from "@/lib/api";
import { Button } from "@/components/ui";
import type { ResaleListing } from "@/lib/server";

export default function ResaleBuyPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [listing, setListing] = useState<ResaleListing | null>(null);
  const [busy, setBusy] = useState(false);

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
        <p className="text-sm text-paper/60">
          Status: {listing.status}. Platform fee 3% + R2 is added at pay. Seller QR is revoked on success.
        </p>
        <Button
          className="w-full"
          disabled={busy || listing.status !== "listed"}
          onClick={async () => {
            if (!getToken()) {
              router.push("/login");
              return;
            }
            setBusy(true);
            try {
              await api(`/api/v1/resale/${id}/buy`, { method: "POST" });
              router.push(`/pay/resale/${id}`);
            } catch (e) {
              toast.error((e as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          Buy this ticket
        </Button>
      </div>
    </div>
  );
}
