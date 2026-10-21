"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api, getToken, zar } from "@/lib/api";
import { eventBlurb, whatsAppHref } from "@/lib/share";
import { Badge, Button } from "@/components/ui";

type Order = {
  id: string;
  status: string;
  total: number;
  event: { title: string; slug: string };
  tickets: { id: string; bookingReference: string; ticketType: string; status: string }[];
};

export default function OrderPage() {
  const { id } = useParams<{ id: string }>();
  const [order, setOrder] = useState<Order | null>(null);
  const [share, setShare] = useState("");
  const [origin, setOrigin] = useState("");

  useEffect(() => {
    api<Order>(`/api/v1/orders/${id}`).then(setOrder).catch((e) => toast.error(e.message));
    setOrigin(window.location.origin);
    if (getToken()) {
      api<{ code: string }>("/api/v1/invite").then((invite) => setShare(invite.code)).catch(() => {});
    }
  }, [id]);

  if (!order) return <p>Loading…</p>;

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <Badge tone={order.status === "paid" ? "moss" : "gold"}>{order.status}</Badge>
      <h1 className="font-display text-4xl">You’re booked</h1>
      <p className="text-paper/70">
        {order.event.title} · {zar(order.total)}. A WhatsApp confirmation is in your message log.
      </p>
      {order.status === "paid" && (
        <div className="card space-y-3 p-5">
          <h2 className="font-display text-2xl">Who’s coming with you?</h2>
          <p className="text-sm text-muted">Send the event, or send one of these tickets to a friend. The old QR dies when they claim it.</p>
          <a
            className="inline-flex rounded-full bg-[#25D366] px-5 py-2.5 text-sm font-semibold text-[#0B1A10]"
            href={whatsAppHref(eventBlurb(order.event.title, "You’re going", `${origin}/events/${order.event.slug}${share ? `?ref=${share}` : ""}`))}
          >
            Send on WhatsApp
          </a>
        </div>
      )}
      <div className="space-y-3">
        {order.tickets.map((t) => (
          <Link key={t.id} href={`/tickets/${t.id}`} className="card block p-4 hover:border-gold/40">
            <p className="text-xs text-gold">{t.bookingReference}</p>
            <p className="font-display text-2xl">{t.ticketType}</p>
            <p className="text-sm text-paper/70">Open QR at the gate</p>
          </Link>
        ))}
      </div>
      {order.status === "paid" && (
        <Button variant="ghost" onClick={async () => {
          try {
            await api(`/api/v1/orders/${id}/refund`, { method: "POST", body: JSON.stringify({ reason: "Changed plans" }) });
            toast.success("Refund approved. QR voided.");
            location.reload();
          } catch (e) {
            toast.error((e as Error).message);
          }
        }}>
          Request refund
        </Button>
      )}
    </div>
  );
}
