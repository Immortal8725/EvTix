"use client";

import { QRCodeSVG } from "qrcode.react";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { api, when } from "@/lib/api";
import { Badge } from "@/components/ui";

type Ticket = {
  id: string;
  bookingReference: string;
  ticketType: string;
  status: string;
  qrData?: string;
  event: { title: string; venueName: string; startDateTime: string; city: string };
};

export default function TicketView() {
  const { id } = useParams<{ id: string }>();
  const [ticket, setTicket] = useState<Ticket | null>(null);

  async function load() {
    const t = await api<Ticket>(`/api/v1/tickets/${id}/qr`);
    setTicket(t);
  }

  useEffect(() => {
    load();
    const i = setInterval(load, 60_000);
    return () => clearInterval(i);
  }, [id]);

  if (!ticket) return <p>Opening ticket…</p>;

  return (
    <div className="mx-auto max-w-md space-y-4 text-center">
      <p className="text-xs uppercase tracking-[0.2em] text-gold">{ticket.bookingReference}</p>
      <h1 className="font-display text-4xl">{ticket.event.title}</h1>
      <p className="text-paper/65">
        {when(ticket.event.startDateTime)} · {ticket.event.venueName}, {ticket.event.city}
      </p>
      <Badge>{ticket.ticketType}</Badge>
      <div className="card mx-auto w-fit p-5">
        {ticket.qrData ? (
          <div className="bg-paper p-3">
            <QRCodeSVG value={ticket.qrData} size={240} level="M" />
          </div>
        ) : (
          <p>QR unavailable</p>
        )}
      </div>
      <p className="text-sm text-paper/55">QR rotates every 4 hours. Brightness up. Screenshots of old codes will fail.</p>
    </div>
  );
}
