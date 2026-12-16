"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Bell, Grid3x3, Heart, Ticket as TicketIcon, UserRound } from "lucide-react";
import { WALLET_KEY, walletFrom, walletStamp } from "@/lib/reach";
import { api, getToken, getUser, SESSION_EVENT, when, type User } from "@/lib/api";
import { LoadError, Skeleton } from "@/components/states";
import { Banner } from "@/components/banner";
import { PhonelessTicket } from "@/components/phoneless-ticket";
import { useT } from "@/lib/i18n";
import { profilePath, type ProfileEvent, type ProfileKind } from "@/lib/profiles";

type Ticket = {
  id: string;
  bookingReference: string;
  ticketType: string;
  status: string;
  event: { title: string; slug: string; startDateTime: string; venueName: string; bannerImageUrl?: string };
};
type Following = { profiles: { kind: ProfileKind; id: string; name: string; slug: string; photoUrl?: string | null }[]; events: ProfileEvent[] };

/** The Profile tab: an Instagram-style profile with tickets and followed events as poster grids. */
export default function TicketsPage() {
  const { t } = useT();
  const [tickets, setTickets] = useState<Ticket[] | null>(null);
  const [following, setFollowing] = useState<Following | null>(null);
  const [needLogin, setNeedLogin] = useState(false);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [tab, setTab] = useState<"tickets" | "following">("tickets");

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
    api<Following>("/api/v1/following").then(setFollowing).catch(() => setFollowing(null));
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
      <ProfileShell name="Your profile" bio="Sign in to see your tickets, the events you follow and your alerts." signedIn={false}>
        <Tabs tab={tab} onTab={setTab} />
        {tab === "tickets"
          ? <Empty icon={<TicketIcon className="size-7" aria-hidden="true" />} title="Your tickets live here" text={t("tickets.signIn") + " " + t("tickets.signInTail")} cta={{ href: "/login?next=%2Ftickets", label: "Sign in" }} />
          : <Empty icon={<Heart className="size-7" aria-hidden="true" />} title="Events from your follows" text="Sign in and follow artists, organisers and venues to see their events here." cta={{ href: "/login?next=%2Ftickets", label: "Sign in" }} />}
      </ProfileShell>
    );
  }

  if (error && !tickets) return <LoadError title="We couldn't load your tickets" message={error} onRetry={() => setAttempt((n) => n + 1)} />;
  if (!tickets) return <Skeleton lines={3} label={t("tickets.loading")} />;

  const events = following?.events ?? [];
  return (
    <ProfileShell name={user?.name || "Your profile"} signedIn tickets={tickets.length} follows={following ? following.profiles.length : undefined}>
      {following && following.profiles.length > 0 && (
        <nav aria-label="Profiles you follow" className="flex gap-3 overflow-x-auto px-4 pb-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {following.profiles.map((p) => (
            <Link key={p.kind + p.id} href={profilePath(p.kind, p.slug)} className="flex w-20 shrink-0 flex-col items-center gap-1 text-center">
              <span className="flex size-14 items-center justify-center rounded-full bg-gold p-0.5">
                <span className="flex size-full items-center justify-center overflow-hidden rounded-full border-2 border-[var(--bg)] bg-input text-sm font-semibold text-paper">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {p.photoUrl ? <img src={p.photoUrl} alt="" className="size-full object-cover" /> : p.name.trim().charAt(0).toUpperCase()}
                </span>
              </span>
              <span className="w-full truncate text-[11px] text-paper">{p.name}</span>
            </Link>
          ))}
        </nav>
      )}
      {savedAt && <p className="mx-4 mb-3 rounded-2xl border border-gold/40 p-3 text-sm">No signal. Showing your offline wallet ({walletStamp(savedAt).toLowerCase()}). QR codes still work.</p>}
      <Tabs tab={tab} onTab={setTab} />
      {tab === "tickets" && (tickets.length ? (
        <>
          <div className="grid grid-cols-3 gap-0.5">
            {tickets.map((t) => (
              <div key={t.id} className="min-w-0 bg-card">
                <Link href={"/tickets/" + t.id} className="relative block aspect-square overflow-hidden bg-input" aria-label={t.event.title}>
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
          <p className="px-4 py-3 text-center text-xs"><a className="text-gold underline" href="/account/lost-phone">{t("tickets.lostPhone")}</a></p>
        </>
      ) : (
        <Empty icon={<TicketIcon className="size-7" aria-hidden="true" />} title={t("tickets.empty")} cta={{ href: "/explore", label: "Explore events" }} />
      ))}
      {tab === "following" && (events.length ? (
        <div className="grid grid-cols-3 gap-0.5">
          {events.map((e) => (
            <Link key={e.id} href={"/events/" + encodeURIComponent(e.slug)} className="relative block aspect-square overflow-hidden bg-input" aria-label={e.title}>
              <Banner src={e.bannerImageUrl} title={e.title} className="h-full" size="thumb" />
              <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent px-1.5 pb-1 pt-5 text-[11px] font-semibold leading-tight text-white">
                <span className="line-clamp-2">{e.title}</span>
                <span className="block font-normal text-white/80">{when(e.startDateTime)}</span>
              </span>
            </Link>
          ))}
        </div>
      ) : (
        <Empty icon={<Heart className="size-7" aria-hidden="true" />} title="No events from your follows yet" text="Follow artists, organisers and venues to see their events here." cta={{ href: "/explore", label: "Find people to follow" }} />
      ))}
    </ProfileShell>
  );
}

/** Profile header: avatar, name, real counts only, and Instagram-style action buttons. */
function ProfileShell({ name, bio, signedIn, tickets, follows, children }: { name: string; bio?: string; signedIn: boolean; tickets?: number; follows?: number; children: React.ReactNode }) {
  const initial = name.trim().charAt(0).toUpperCase();
  const base = "inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg px-3 text-sm font-semibold hover:opacity-90";
  const button = base + " bg-[var(--surface)] text-paper";
  return (
    <div className="-mx-4 -mt-6 w-auto max-w-3xl md:mx-auto">
      <header className="px-4 pb-4 pt-2">
        <div className="flex items-center gap-6">
          <span className="flex size-20 shrink-0 items-center justify-center rounded-full bg-gold p-0.5" aria-hidden="true">
            <span className="flex size-full items-center justify-center rounded-full border-2 border-[var(--bg)] bg-input text-2xl font-semibold text-paper">
              {signedIn && /[A-Z0-9]/.test(initial) ? initial : <UserRound className="size-9" />}
            </span>
          </span>
          {signedIn ? (
            <div className="flex flex-1 justify-around text-center">
              {tickets != null && <Count n={tickets} one="ticket" many="tickets" />}
              {follows != null && <Link href="/following"><Count n={follows} one="following" many="following" /></Link>}
            </div>
          ) : (
            <h1 className="min-w-0 flex-1 truncate text-xl font-semibold text-paper">{name}</h1>
          )}
        </div>
        {signedIn && <h1 className="mt-3 truncate text-base font-semibold text-paper">{name}</h1>}
        {bio && <p className={(signedIn ? "" : "mt-3 ") + "text-sm text-muted"}>{bio}</p>}
        <div className={"mt-3 grid gap-2 " + (signedIn ? "grid-cols-2" : "grid-cols-3")}>
          {!signedIn && <Link href="/login?next=%2Ftickets" className={base + " bg-gold text-ink"}>Sign in</Link>}
          <Link href="/following" className={button}>Following</Link>
          <Link href="/account/notifications" className={button}><Bell className="size-4" aria-hidden="true" /> Alerts</Link>
        </div>
      </header>
      {children}
    </div>
  );
}

function Count({ n, one, many }: { n: number; one: string; many: string }) {
  return <p className="text-sm"><span className="block text-lg font-semibold text-paper">{n}</span><span className="text-muted">{n === 1 ? one : many}</span></p>;
}

function Tabs({ tab, onTab }: { tab: "tickets" | "following"; onTab: (t: "tickets" | "following") => void }) {
  const item = (id: "tickets" | "following", label: string, icon: React.ReactNode) => (
    <button type="button" role="tab" aria-selected={tab === id} onClick={() => onTab(id)}
      className={"inline-flex min-h-11 items-center justify-center gap-2 text-sm font-semibold " + (tab === id ? "border-b-2 border-paper text-paper" : "border-b-2 border-transparent text-muted")}>
      {icon} {label}
    </button>
  );
  return (
    <div role="tablist" aria-label="Profile" className="grid grid-cols-2 border-b border-line">
      {item("tickets", "Tickets", <Grid3x3 className="size-4" aria-hidden="true" />)}
      {item("following", "Following", <Heart className="size-4" aria-hidden="true" />)}
    </div>
  );
}

function Empty({ icon, title, text, cta }: { icon: React.ReactNode; title: string; text?: string; cta?: { href: string; label: string } }) {
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-10 text-center">
      <span className="flex size-14 items-center justify-center rounded-full border-2 border-paper text-paper">{icon}</span>
      <p className="text-lg font-semibold text-paper">{title}</p>
      {text && <p className="max-w-xs text-sm text-muted">{text}</p>}
      {cta && <Link href={cta.href} className="text-sm font-semibold text-gold">{cta.label}</Link>}
    </div>
  );
}
