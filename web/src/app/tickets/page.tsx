"use client";

import Link from "next/link";
import Image from "next/image";
import { useEffect, useState } from "react";
import { WALLET_KEY, walletFrom, walletStamp } from "@/lib/reach";
import { api, getToken, when } from "@/lib/api";
import { Badge } from "@/components/ui";
import { LoadError, Skeleton } from "@/components/states";
import { Banner } from "@/components/banner";
import { PhonelessTicket } from "@/components/phoneless-ticket";
import { useT } from "@/lib/i18n";

type Ticket = {
  id: string;
  bookingReference: string;
  ticketType: string;
  status: string;
  event: { title: string; slug: string; startDateTime: string; venueName: string; bannerImageUrl?: string };
};

export default function TicketsPage() {
  const { t } = useT();
  const [tickets, setTickets] = useState<Ticket[] | null>(null);
  const [needLogin, setNeedLogin] = useState(false);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [savedAt, setSavedAt] = useState<number | null>(null);

  useEffect(() => {
    if (!getToken()) {
      setNeedLogin(true);
      return;
    }
    setError("");
    api<{ tickets: Ticket[] }>("/api/v1/tickets/my")
      .then((d) => {
        setTickets(d.tickets || []);
        setSavedAt(null);
        try {
          const keep = new Set(walletFrom((d.tickets || []).map((t) => ({ id: t.id, title: t.event.title, startDateTime: t.event.startDateTime, venueName: t.event.venueName, ticketType: t.ticketType, bookingReference: t.bookingReference, status: t.status }))).map((w) => w.id));
          localStorage.setItem(WALLET_KEY, JSON.stringify({ at: Date.now(), tickets: (d.tickets || []).filter((t) => keep.has(t.id)) }));
        } catch {
          /* storage full: the live list still shows */
        }
      })
      .catch((e) => {
        const saved = JSON.parse(localStorage.getItem(WALLET_KEY) || "null") as { at: number; tickets: Ticket[] } | null;
        if (saved?.tickets?.length) {
          setTickets(saved.tickets);
          setSavedAt(saved.at);
        } else setError((e as Error).message);
      });
  }, [attempt]);

  if (needLogin) {
    return (
      <p>
        <Link href="/login" className="text-gold">{t("tickets.signIn")}</Link> {t("tickets.signInTail")}
      </p>
    );
  }

  if (error && !tickets) return <LoadError title="We couldn't load your tickets" message={error} onRetry={() => setAttempt((n) => n + 1)} />;
  if (!tickets) return <Skeleton lines={3} label={t("tickets.loading")} />;
  if (!tickets.length) {
    return <p className="text-paper/70">{t("tickets.empty")}</p>;
  }

  return (
    <div className="space-y-5">
      <h1 className="flex items-center gap-3 font-display text-4xl">
        <Image src="/azantix-brand-icon.svg" alt="" width={32} height={32} className="shrink-0" unoptimized />
        {t("tickets.title")}
      </h1>
      {savedAt && <p className="rounded-2xl border border-gold/40 p-3 text-sm">No signal. Showing your offline wallet ({walletStamp(savedAt).toLowerCase()}). QR codes still work.</p>}
      <a className="text-xs text-gold underline" href="/account/lost-phone">{t("tickets.lostPhone")}</a>
      <div className="grid gap-4 md:grid-cols-2">
        {tickets.map((t) => (
          <div key={t.id} className="card overflow-hidden hover:border-gold/40">
          <Link href={`/tickets/${t.id}`} className="block">
            <Banner src={t.event.bannerImageUrl} title={t.event.title} className="h-28" />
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
