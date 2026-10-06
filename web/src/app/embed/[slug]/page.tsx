"use client";

import { Suspense, useEffect, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { SaleDesk } from "@/components/sale-desk";
import type { Event } from "@/lib/server";

export default function EmbedShopPage() {
  return (
    <Suspense fallback={<p className="p-6">Opening the shop…</p>}>
      <EmbedShop />
    </Suspense>
  );
}

function EmbedShop() {
  const { slug } = useParams<{ slug: string }>();
  const search = useSearchParams();
  const [event, setEvent] = useState<Event | null>(null);
  const [blocked, setBlocked] = useState("");

  useEffect(() => {
    const parent = search.get("parent") || (typeof document !== "undefined" ? document.referrer : "");
    const query = parent ? `?parent=${encodeURIComponent(parent)}` : "";
    fetch(`/api/v1/embed/${encodeURIComponent(slug)}${query}`)
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setBlocked((data as { error?: string }).error || "This site is not allowed to embed this shop");
          return;
        }
        setEvent(data as Event);
      })
      .catch(() => setBlocked("This site is not allowed to embed this shop"));
  }, [slug, search]);

  if (blocked) {
    return (
      <div className="mx-auto max-w-lg p-6">
        <div className="card space-y-3 p-6">
          <p className="text-xs uppercase tracking-[0.2em] text-gold">Azantix shop</p>
          <h1 className="font-display text-4xl">This site is not on the list</h1>
          <p className="text-paper/75">{blocked}</p>
        </div>
      </div>
    );
  }
  if (!event) return <p className="p-6">Opening the shop…</p>;

  return (
    <div className="mx-auto max-w-lg space-y-4 p-4">
      <p className="text-xs uppercase tracking-[0.2em] text-gold">Tickets · {event.city}</p>
      <h1 className="font-display text-4xl">{event.title}</h1>
      <p className="text-sm text-paper/70">
        Checkout uses the same {event.country === "NG" ? "Paystack" : event.country === "KE" ? "M-Pesa" : "Peach"} rails as Azantix. Nothing on this page marks an order paid.
      </p>
      <SaleDesk event={event} embedded />
    </div>
  );
}
