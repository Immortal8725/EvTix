"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api, getToken, when } from "@/lib/api";
import { Badge } from "@/components/ui";
import { PhonelessTicket } from "@/components/phoneless-ticket";

type Ticket = {
  id: string;
  bookingReference: string;
  ticketType: string;
  status: string;
  event: { title: string; slug: string; startDateTime: string; venueName: string; bannerImageUrl?: string };
};

export default function TicketsPage() {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [needLogin, setNeedLogin] = useState(false);

  useEffect(() => {
    if (!getToken()) {
      setNeedLogin(true);
      return;
    }
    api<{ tickets: Ticket[] }>("/api/v1/tickets/my").then((d) => setTickets(d.tickets));
  }, []);

  if (needLogin) {
    return (
      <p>
        <Link href="/login" className="text-gold">Sign in</Link> to see your tickets.
      </p>
    );
  }

  if (!tickets.length) {
    return <p className="text-paper/70">No tickets yet. Buy one and it lands here. You can also print it or send it by SMS.</p>;
  }

  return (
    <div className="space-y-5">
      <h1 className="font-display text-4xl">My tickets</h1>
      <div className="grid gap-4 md:grid-cols-2">
        {tickets.map((t) => (
          <div key={t.id} className="card overflow-hidden hover:border-gold/40">
          <Link href={`/tickets/${t.id}`} className="block">
            {t.event.bannerImageUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={t.event.bannerImageUrl} alt="" className="h-28 w-full object-cover" />
            )}
            <div className="p-4">
              <Badge tone={t.status === "valid" ? "moss" : "mute"}>{t.status}</Badge>
              <h2 className="mt-2 font-display text-2xl">{t.event.title}</h2>
              <p className="text-sm text-paper/70">
                {t.ticketType} · {when(t.event.startDateTime)} · {t.event.venueName}
              </p>
              <p className="mt-2 font-mono text-xs text-gold">{t.bookingReference}</p>
            </div>
          </Link>
          {t.status === "valid" && <PhonelessTicket ticketId={t.id} />}
          </div>
        ))}
      </div>
    </div>
  );
}
