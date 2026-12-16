"use client";

import Link from "next/link";
import Image from "next/image";
import { useEffect, useState } from "react";
import { WALLET_KEY, readOwnedWallet, walletFrom, walletStamp } from "@/lib/reach";
import { api, ApiHttpError, getToken, getUser, SESSION_EVENT, when } from "@/lib/api";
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

function isTicket(value: unknown): value is Ticket {
  if (!value || typeof value !== "object") return false;
  const t = value as Partial<Ticket>;
  return typeof t.id === "string" && typeof t.bookingReference === "string"
    && typeof t.ticketType === "string" && typeof t.status === "string"
    && typeof t.event?.title === "string" && typeof t.event?.slug === "string"
    && typeof t.event?.startDateTime === "string" && typeof t.event?.venueName === "string";
}

function ownerId() {
  try { return getUser()?.id || null; } catch { return null; }
}

export default function TicketsPage() {
  const { t } = useT();
  const [tickets, setTickets] = useState<Ticket[] | null>(null);
  const [needLogin, setNeedLogin] = useState(false);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [savedAt, setSavedAt] = useState<number | null>(null);

  useEffect(() => {
    const token = getToken();
    const owner = ownerId();
    const request = new AbortController();
    let live = true;
    setNeedLogin(!token);
    setTickets(null);
    setSavedAt(null);
    setError("");

    const reconnect = () => setAttempt((n) => n + 1);
    const sessionChanged = () => {
      if (token === getToken() && owner === ownerId()) return;
      setTickets(null);
      setSavedAt(null);
      request.abort();
      reconnect();
    };
    window.addEventListener("online", reconnect);
    window.addEventListener(SESSION_EVENT, sessionChanged);
    window.addEventListener("storage", sessionChanged);

    if (token) api<{ tickets: Ticket[] }>("/api/v1/tickets/my", { signal: request.signal, cache: "no-store" })
      .then((d) => {
        if (!live || request.signal.aborted || token !== getToken() || owner !== ownerId()) return;
        const list = Array.isArray(d.tickets) ? d.tickets.filter(isTicket) : [];
        setTickets(list);
        if (!owner) return;
        try {
          const keep = new Set(walletFrom(list.map((t) => ({ id: t.id, title: t.event.title, startDateTime: t.event.startDateTime, venueName: t.event.venueName, ticketType: t.ticketType, bookingReference: t.bookingReference, status: t.status }))).map((w) => w.id));
          localStorage.setItem(WALLET_KEY, JSON.stringify({ ownerId: owner, at: Date.now(), tickets: list.filter((t) => keep.has(t.id)) }));
        } catch {
          /* The live list still shows if storage is blocked or full. */
        }
      })
      .catch((e: unknown) => {
        if (!live || request.signal.aborted || token !== getToken() || owner !== ownerId()) return;
        if (e instanceof ApiHttpError && (e.status === 401 || e.status === 403)) {
          setNeedLogin(true);
          return;
        }
        // Only use this browser's saved tickets on a network or server failure, never an access denial.
        const unavailable = e instanceof TypeError || (e instanceof ApiHttpError && e.status >= 500);
        if (unavailable) {
          try {
            const saved = readOwnedWallet(localStorage.getItem(WALLET_KEY), owner, isTicket);
            if (saved) {
              setTickets(saved.tickets);
              setSavedAt(saved.at);
              return;
            }
          } catch {
            /* Unavailable browser storage is not an empty ticket wallet. */
          }
          setError("We couldn’t reach Azantix. Check your connection and try again.");
          return;
        }
        setError(e instanceof Error ? e.message : "Please try again.");
      });
    return () => {
      live = false;
      request.abort();
      window.removeEventListener("online", reconnect);
      window.removeEventListener(SESSION_EVENT, sessionChanged);
      window.removeEventListener("storage", sessionChanged);
    };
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
      {savedAt && <p className="rounded-2xl border border-gold/40 p-3 text-sm">Couldn’t refresh tickets. Showing your saved wallet ({walletStamp(savedAt).toLowerCase()}).</p>}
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
