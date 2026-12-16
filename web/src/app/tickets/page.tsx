"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { WALLET_KEY, walletFrom, walletStamp } from "@/lib/reach";
import { api, getToken, when } from "@/lib/api";
import { LoadError, Skeleton } from "@/components/states";
import { Banner } from "@/components/banner";
import { PhonelessTicket } from "@/components/phoneless-ticket";
import { useT } from "@/lib/i18n";
import { getUser, SESSION_EVENT, type User } from "@/lib/api";
import { Grid3x3, Ticket as TicketIcon, UserRound } from "lucide-react";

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
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    const sync = () => setUser(getUser());
    sync();
    window.addEventListener(SESSION_EVENT, sync);
    return () => window.removeEventListener(SESSION_EVENT, sync);
  }, []);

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
      <ProfileShell name="Your profile" subtitle="Sign in to see your tickets and saved events.">
        <div className="flex flex-col items-center gap-4 px-6 py-14 text-center">
          <span className="flex size-16 items-center justify-center rounded-full border-2 border-line"><TicketIcon className="size-8 text-muted" aria-hidden="true" /></span>
          <p className="text-lg font-semibold text-paper">Your tickets live here</p>
          <p className="max-w-xs text-sm text-muted">{t("tickets.signIn")} {t("tickets.signInTail")}</p>
          <Link href="/login?next=%2Ftickets" className="inline-flex min-h-11 items-center rounded-full bg-gold px-8 text-sm font-semibold text-ink">Sign in</Link>
        </div>
      </ProfileShell>
    );
  }

  if (error && !tickets) return <LoadError title="We couldn't load your tickets" message={error} onRetry={() => setAttempt((n) => n + 1)} />;
  if (!tickets) return <Skeleton lines={3} label={t("tickets.loading")} />;
  if (!tickets.length) {
    return (
      <ProfileShell name={user?.name || "Your profile"} subtitle={t("tickets.empty")} count={0}>
        <div className="flex flex-col items-center gap-4 px-6 py-14 text-center">
          <span className="flex size-16 items-center justify-center rounded-full border-2 border-line"><TicketIcon className="size-8 text-muted" aria-hidden="true" /></span>
          <p className="text-lg font-semibold text-paper">{t("tickets.empty")}</p>
          <Link href="/explore" className="inline-flex min-h-11 items-center rounded-full bg-gold px-8 text-sm font-semibold text-ink">Explore events</Link>
        </div>
      </ProfileShell>
    );
  }

  return (
    <ProfileShell name={user?.name || t("tickets.title")} count={tickets.length}>
      {savedAt && <p className="mx-4 rounded-2xl border border-gold/40 p-3 text-sm">No signal. Showing your offline wallet ({walletStamp(savedAt).toLowerCase()}). QR codes still work.</p>}
      <div className="flex items-center justify-between border-b border-line px-4">
        <p className="inline-flex min-h-11 items-center gap-2 border-b-2 border-paper text-sm font-semibold text-paper"><Grid3x3 className="size-4" aria-hidden="true" /> {t("tickets.title")}</p>
        <a className="text-xs text-gold underline" href="/account/lost-phone">{t("tickets.lostPhone")}</a>
      </div>
      <div className="grid grid-cols-3 gap-0.5">
        {tickets.map((t) => (
          <div key={t.id} className="min-w-0 bg-card">
            <Link href={`/tickets/${t.id}`} className="relative block aspect-square overflow-hidden bg-input" aria-label={t.event.title}>
              <Banner src={t.event.bannerImageUrl} title={t.event.title} className="h-full" size="thumb" />
              <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent px-1.5 pb-1 pt-5 text-[11px] font-semibold leading-tight text-white">
                <span className="line-clamp-2">{t.event.title}</span>
              </span>
            </Link>
            <p className="truncate px-1.5 pt-1 text-[11px] text-muted">{t.ticketType} · {when(t.event.startDateTime)}</p>
            <p className="truncate px-1.5 font-mono text-[11px] text-gold">{t.bookingReference}</p>
            {t.status === "valid" && <div className="px-1.5 pb-1"><PhonelessTicket ticketId={t.id} /></div>}
          </div>
        ))}
      </div>
    </ProfileShell>
  );
}

/** Profile-style header: avatar, name, ticket count, and links, then the ticket grid. */
function ProfileShell({ name, subtitle, count, children }: { name: string; subtitle?: string; count?: number; children: React.ReactNode }) {
  const initial = name.trim().charAt(0).toUpperCase();
  return (
    <div className="-mx-4 -my-6 w-auto max-w-3xl md:mx-auto">
      <header className="px-4 pb-4 pt-2">
        <div className="flex items-center gap-6">
          <span className="flex size-20 shrink-0 items-center justify-center rounded-full bg-gold p-0.5" aria-hidden="true">
            <span className="flex size-full items-center justify-center rounded-full border-2 border-[var(--bg)] bg-input text-2xl font-semibold text-paper">
              {count != null && initial && /[A-Z0-9]/.test(initial) ? initial : <UserRound className="size-8" />}
            </span>
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-xl font-semibold text-paper">{name}</h1>
            {count != null && (
              <p className="mt-2 text-sm text-paper"><span className="font-semibold">{count}</span> <span className="text-muted">{count === 1 ? "ticket" : "tickets"}</span></p>
            )}
          </div>
        </div>
        {subtitle && <p className="mt-3 text-sm text-muted">{subtitle}</p>}
        <div className="mt-4 grid grid-cols-2 gap-2">
          <Link href="/following" className="inline-flex min-h-10 items-center justify-center rounded-lg bg-input text-sm font-semibold text-paper">Following</Link>
          <Link href="/account/notifications" className="inline-flex min-h-10 items-center justify-center rounded-lg bg-input text-sm font-semibold text-paper">Notifications</Link>
        </div>
      </header>
      {children}
    </div>
  );
}
