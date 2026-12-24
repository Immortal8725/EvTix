"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Bell, Grid3x3, Heart, Lock, QrCode, Repeat2, Ticket as TicketIcon, UserPlus } from "lucide-react";
import { WallPostCard } from "@/components/wall-post-card";
import { fetchUserWall, togglePostLike, type UserWallResponse } from "@/lib/shops";
import { WALLET_KEY, walletFrom, walletStamp } from "@/lib/reach";
import { api, clearSession, getToken, getUser, isSessionRejected, safeNext, SESSION_EVENT, when, type User } from "@/lib/api";
import { nativeShare } from "@/lib/share";
import { Skeleton } from "@/components/states";
import { Banner } from "@/components/banner";
import { PhonelessTicket } from "@/components/phoneless-ticket";
import { useT } from "@/lib/i18n";
import { ProfileAvatar, RemoveProfilePicture } from "@/components/profile-avatar";
import { KIND_LABEL, profilePath, type ProfileEvent, type ProfileKind } from "@/lib/profiles";
import { ConnectionsModal, EditProfileModal, ShareProfileModal } from "@/components/social-ui";
import { CloseFriendsModal } from "@/components/social-phases-ui";
import { fetchMyProfile, updateMyProfile, type SocialProfile } from "@/lib/social";

type Ticket = {
  id: string;
  bookingReference: string;
  ticketType: string;
  status: string;
  event: { title: string; slug: string; startDateTime: string; venueName: string; bannerImageUrl?: string };
};
type FollowedProfile = { kind: ProfileKind; id: string; name: string; slug: string; photoUrl?: string | null };
type Following = { profiles: FollowedProfile[]; events: ProfileEvent[] };
type Suggestion = { kind: ProfileKind; id: string; slug: string; name: string; photoUrl?: string | null; followerCount: number; city?: string | null; verified?: boolean };
type Tab = "wall" | "tickets" | "following";

const LOGIN = "/login?next=" + encodeURIComponent("/tickets");

/** The Profile tab in the Azantix identity: avatar and counts, @handle and bio, actions, discover people, tabs, and a poster grid. */
export default function TicketsPage() {
  const { t } = useT();
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [socialProfile, setSocialProfile] = useState<SocialProfile | null>(null);
  const [tickets, setTickets] = useState<Ticket[] | null>(null);
  const [following, setFollowing] = useState<Following | null>(null);
  const [discover, setDiscover] = useState<Suggestion[]>([]);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [tab, setTab] = useState<Tab>("tickets");
  const [myWall, setMyWall] = useState<UserWallResponse | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [listMode, setListMode] = useState<"followers" | "following" | null>(null);
  const [closeFriendsOpen, setCloseFriendsOpen] = useState(false);

  useEffect(() => {
    const sync = () => {
      setUser(getUser());
      setSignedIn(!!getToken());
    };
    sync();
    window.addEventListener(SESSION_EVENT, sync);
    return () => window.removeEventListener(SESSION_EVENT, sync);
  }, []);

  useEffect(() => {
    if (typeof window !== "undefined" && new URLSearchParams(window.location.search).get("edit") === "1" && socialProfile) {
      setEditOpen(true);
    }
  }, [socialProfile]);

  // Discover people: the public organiser, venue and artist profiles listed in the profile sitemap.
  useEffect(() => {
    let live = true;
    fetch("/api/v1/profiles/sitemap", { cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<{ kind: ProfileKind; slug: string }[]>) : []))
      .then((rows) => Promise.all(rows.slice(0, 12).map((row) =>
        fetch("/api/v1/profiles/" + row.kind + "/" + encodeURIComponent(row.slug), { cache: "no-store" })
          .then((r) => (r.ok ? (r.json() as Promise<Suggestion>) : null))
          .catch(() => null))))
      .then((list) => { if (live) setDiscover(list.filter((p): p is Suggestion => !!p && !!p.id && !!p.name)); })
      .catch(() => { if (live) setDiscover([]); });
    return () => { live = false; };
  }, []);

  const [sessionEnded, setSessionEnded] = useState(false);

  useEffect(() => {
    if (!signedIn) {
      setSocialProfile(null);
      return;
    }
    setError("");
    setSessionEnded(false);
    const sentWith = getToken();
    fetchMyProfile().then(setSocialProfile).catch(() => setSocialProfile(null));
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
        if (isSessionRejected(e)) {
          if (getToken() && getToken() !== sentWith) { setAttempt((n) => n + 1); return; }
          if (getToken() === sentWith) clearSession();
          setTickets(null);
          setFollowing(null);
          setSocialProfile(null);
          setSavedAt(null);
          setSessionEnded(true);
          return;
        }
        const saved = JSON.parse(localStorage.getItem(WALLET_KEY) || "null") as { at: number; tickets: Ticket[] } | null;
        if (saved?.tickets?.length) {
          setTickets(saved.tickets);
          setSavedAt(saved.at);
        } else setError(e instanceof TypeError || !(e as Error).message ? "We couldn't reach Azantix. Check your connection and try again." : (e as Error).message);
      });
  }, [signedIn, attempt]);

  if (signedIn === null) return <Skeleton lines={3} label={t("tickets.loading")} />;
  if (signedIn && !tickets && !error) return <Skeleton lines={3} label={t("tickets.loading")} />;
  const ticketsFailed = !!signedIn && !!error && !tickets;

  const mine = signedIn ? tickets ?? [] : [];
  const followed = following?.profiles ?? [];
  const events = following?.events ?? [];
  const followedIds = new Set(followed.map((p) => p.kind + p.id));
  const suggestions = discover.filter((p) => !followedIds.has(p.kind + p.id));

  const displayName = signedIn ? socialProfile?.displayName || user?.name || "Your profile" : "Your profile";
  const pendingCount = socialProfile?.pendingRequestCount ?? 0;

  return (
    <div className="-mx-4 -mt-6 w-auto max-w-3xl md:mx-auto">
      <header className="px-4 pb-3 pt-3">
        <div className="flex items-center gap-5">
          <ProfileAvatar
            serverSrc={socialProfile?.avatarUrl ?? null}
            onUploaded={async (dataUrl) => {
              const updated = await updateMyProfile({ avatarUrl: dataUrl });
              setSocialProfile(updated);
            }}
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <h1 className="truncate text-base font-semibold text-paper">{displayName}</h1>
              {socialProfile?.isPrivate && <Lock className="size-3.5 shrink-0 text-gold" aria-label="Private account" />}
            </div>
            {signedIn && socialProfile?.handle && (
              <Link href={"/u/" + encodeURIComponent(socialProfile.handle)} className="block truncate text-xs font-medium text-gold hover:underline">
                @{socialProfile.handle}
              </Link>
            )}
            <div className="mt-2 flex gap-6 text-left">
              <Count n={signedIn && !ticketsFailed ? mine.length : null} one="ticket" many="tickets" />
              {signedIn && socialProfile ? (
                <button type="button" onClick={() => setListMode("followers")} className="text-left hover:opacity-80">
                  <Count n={socialProfile.followerCount} one="follower" many="followers" />
                </button>
              ) : (
                <Count n={null} one="follower" many="followers" />
              )}
              {signedIn && socialProfile ? (
                <button type="button" onClick={() => setListMode("following")} className="text-left hover:opacity-80">
                  <Count n={socialProfile.followingCount} one="following" many="following" />
                </button>
              ) : signedIn && following ? (
                <Link href="/following"><Count n={followed.length} one="following" many="following" /></Link>
              ) : (
                <Count n={null} one="following" many="following" />
              )}
            </div>
          </div>
        </div>
        <p className="mt-3 whitespace-pre-line text-sm text-paper">
          {signedIn
            ? socialProfile?.bio || "Your tickets and the events from profiles you follow."
            : "Sign in to see your tickets, connect with friends and manage your Azantix profile."}
        </p>
        {!signedIn && sessionEnded && (
          <p role="status" className="mt-2 text-sm text-muted">Your session has ended. Sign in again to see your tickets.</p>
        )}
        <div className="mt-3 flex gap-2">
          {signedIn ? (
            <>
              <button type="button" onClick={() => setEditOpen(true)} disabled={!socialProfile} className={button}>
                Edit profile
              </button>
              <button type="button" onClick={() => setShareOpen(true)} disabled={!socialProfile} className={button + " gap-1.5"}>
                <QrCode className="size-3.5 text-gold" aria-hidden="true" />
                <span>Share profile</span>
              </button>
              <Link href="/account/notifications" aria-label="Notifications" className={button + " relative !flex-none w-11 px-0"}>
                <Bell className="size-4" aria-hidden="true" />
                {pendingCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex min-w-5 items-center justify-center rounded-full bg-gold px-1 text-[10px] font-bold text-ink">
                    {pendingCount}
                  </span>
                )}
              </Link>
              <Link href="/explore?view=people" aria-label="Find people" className={button + " !flex-none w-11 px-0"}>
                <UserPlus className="size-4" aria-hidden="true" />
              </Link>
            </>
          ) : (
            <>
              <Link href={LOGIN} className={button + " !bg-gold !text-ink"}>Sign in</Link>
              <ShareFallbackButton />
              <Link href="/explore?view=people" aria-label="Find people" className={button + " !flex-none w-11 px-0"}>
                <UserPlus className="size-4" aria-hidden="true" />
              </Link>
            </>
          )}
        </div>
        {signedIn && (
          <div className="mt-2.5 flex gap-2 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <Link href="/messages" className="inline-flex min-h-8 shrink-0 items-center rounded-full border border-line bg-[var(--surface)] px-3 text-xs font-semibold text-paper hover:border-gold">Messages</Link>
            <Link href="/squads" className="inline-flex min-h-8 shrink-0 items-center rounded-full border border-line bg-[var(--surface)] px-3 text-xs font-semibold text-paper hover:border-gold">Squads</Link>
            <Link href="/shops/manage" className="inline-flex min-h-8 shrink-0 items-center rounded-full border border-gold/50 bg-gold/10 px-3 text-xs font-semibold text-[var(--gold-text)] hover:bg-gold/20">Open / Manage Shop</Link>
              <Link href="/organizer/tiers" className="inline-flex min-h-8 shrink-0 items-center rounded-full border border-line bg-[var(--surface)] px-3 text-xs font-semibold text-paper hover:border-gold">Organiser Tiers</Link>
            <Link href="/communities" className="inline-flex min-h-8 shrink-0 items-center rounded-full border border-line bg-[var(--surface)] px-3 text-xs font-semibold text-paper hover:border-gold">Clubs</Link>
            <button type="button" onClick={() => setCloseFriendsOpen(true)} className="inline-flex min-h-8 shrink-0 items-center rounded-full border border-gold/40 bg-gold/10 px-3 text-xs font-semibold text-gold hover:bg-gold/20">Close Friends</button>
          </div>
        )}
        <RemoveProfilePicture
          hasServerPhoto={!!socialProfile?.avatarUrl}
          onRemoved={async () => {
            if (!socialProfile) return;
            const updated = await updateMyProfile({ clearAvatar: true });
            setSocialProfile(updated);
          }}
        />
      </header>

      {signedIn && followed.length > 0 && (
        <nav aria-label="Profiles you follow" className="flex gap-3 overflow-x-auto px-4 pb-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {followed.map((p) => (
            <Link key={p.kind + p.id} href={profilePath(p.kind, p.slug)} className="flex w-20 shrink-0 flex-col items-center gap-1 text-center">
              <Avatar name={p.name} src={p.photoUrl} className="size-14" />
              <span className="w-full truncate text-[11px] text-paper">{p.name}</span>
            </Link>
          ))}
        </nav>
      )}

      {suggestions.length > 0 && (
        <section id="discover-people" aria-labelledby="discover-people-h" className="scroll-mt-16 pb-3">
          <div className="flex items-center justify-between px-4 pb-2">
            <h2 id="discover-people-h" className="text-sm font-semibold text-paper">Discover people</h2>
            <Link href="/explore?view=people" className="text-sm font-semibold text-gold">See all</Link>
          </div>
          <ul className="flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {suggestions.map((p) => (
              <li key={p.kind + p.id} className="flex w-40 shrink-0 flex-col items-center rounded-xl border border-line bg-card px-3 py-3 text-center">
                <Link href={profilePath(p.kind, p.slug)} className="flex flex-col items-center gap-1">
                  <Avatar name={p.name} src={p.photoUrl} className="size-20" />
                  <span className="mt-1 line-clamp-1 text-sm font-semibold text-paper">{p.name}</span>
                  <span className="text-xs text-muted">{KIND_LABEL[p.kind]}{p.city ? " · " + p.city : ""}</span>
                  <span className="text-xs text-muted">{p.followerCount} {p.followerCount === 1 ? "follower" : "followers"}</span>
                </Link>
                <FollowAction profile={p} signedIn={signedIn} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <div role="tablist" aria-label="Profile" className="grid grid-cols-3 border-y border-line">
        <TabButton active={tab === "wall"} onClick={() => setTab("wall")} label="My Wall"><Repeat2 className="size-5" aria-hidden="true" /></TabButton>
        <TabButton active={tab === "tickets"} onClick={() => setTab("tickets")} label="Tickets"><Grid3x3 className="size-5" aria-hidden="true" /></TabButton>
        <TabButton active={tab === "following"} onClick={() => setTab("following")} label="Events from profiles you follow"><Heart className="size-5" aria-hidden="true" /></TabButton>
      </div>

      {savedAt && tab === "tickets" && <p className="mx-4 mt-3 rounded-2xl border border-gold/40 p-3 text-sm">No signal. Showing your offline wallet ({walletStamp(savedAt).toLowerCase()}). QR codes still work.</p>}

      {!signedIn && <SignInGrid text={tab === "wall" ? "Sign in to see your posts and reposts on your Wall." : tab === "tickets" ? "Sign in to see your tickets here." : "Sign in to see events from profiles you follow."} />}

      {signedIn && tab === "wall" && (
        <div className="space-y-4 px-4 py-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-paper">My Wall (Posts &amp; Reposts)</h2>
            <Link href="/posts?compose=1" className="inline-flex min-h-8 items-center rounded-full bg-gold px-3 text-xs font-semibold text-ink hover:bg-gold-hover">
              + New Post
            </Link>
          </div>
          {myWall && myWall.posts.length > 0 ? (
            <div className="space-y-3">
              {myWall.posts.map((post) => (
                <WallPostCard
                  key={post.id}
                  post={post}
                  onLike={async (postId) => {
                    try {
                      const res = await togglePostLike(postId);
                      setMyWall((prev) =>
                        prev
                          ? {
                              ...prev,
                              posts: prev.posts.map((p) =>
                                p.id === postId ? { ...p, likedByMe: res.liked, likeCount: res.likeCount } : p,
                              ),
                            }
                          : prev,
                      );
                    } catch { /* ignore */ }
                  }}
                />
              ))}
            </div>
          ) : (
            <EmptyGrid icon={<Repeat2 className="size-7" aria-hidden="true" />} text="Your Wall is empty — share a post or repost a shop or event." href="/posts" cta="Go to Posts" />
          )}
        </div>
      )}

      {ticketsFailed && tab === "tickets" && (
        <div role="alert" className="mx-4 my-6 space-y-3 rounded-2xl border border-line bg-card p-5 text-center">
          <p className="font-semibold text-paper">We couldn&apos;t load your tickets</p>
          <p className="text-sm text-muted">{error}</p>
          <button type="button" onClick={() => setAttempt((n) => n + 1)} className="inline-flex min-h-10 items-center justify-center rounded-lg bg-gold px-5 text-sm font-semibold text-ink">
            Try again
          </button>
        </div>
      )}

      {signedIn && !ticketsFailed && tab === "tickets" && (mine.length ? (
        <>
          <div className="grid grid-cols-3 gap-0.5">
            {mine.map((tk) => (
              <div key={tk.id} className="min-w-0 bg-card">
                <Link href={"/tickets/" + tk.id} className="relative block aspect-square overflow-hidden bg-input" aria-label={tk.event.title}>
                  <Banner src={tk.event.bannerImageUrl} title={tk.event.title} className="h-full" size="thumb" />
                  <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent px-1.5 pb-1 pt-5 text-[11px] font-semibold leading-tight text-white">
                    <span className="line-clamp-2">{tk.event.title}</span>
                  </span>
                </Link>
                <p className="truncate px-1.5 pt-1 text-[11px] text-muted">{tk.ticketType} · {when(tk.event.startDateTime)}</p>
                <p className="truncate px-1.5 font-mono text-[11px] text-gold">{tk.bookingReference}</p>
                {tk.status === "valid" && <div className="px-1.5 pb-1"><PhonelessTicket ticketId={tk.id} /></div>}
              </div>
            ))}
          </div>
          <p className="px-4 py-3 text-center text-xs"><a className="text-gold underline" href="/account/lost-phone">{t("tickets.lostPhone")}</a></p>
        </>
      ) : <EmptyGrid icon={<TicketIcon className="size-7" aria-hidden="true" />} text={t("tickets.empty")} href="/explore" cta="Explore events" />)}

      {signedIn && tab === "following" && (events.length ? (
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
      ) : <EmptyGrid icon={<Heart className="size-7" aria-hidden="true" />} text="No events from your follows yet." href="/explore?view=people" cta="Find people to follow" />)}

      {socialProfile && (
        <>
          <EditProfileModal
            open={editOpen}
            onClose={() => setEditOpen(false)}
            profile={socialProfile}
            onSaved={setSocialProfile}
          />
          <ShareProfileModal
            open={shareOpen}
            onClose={() => setShareOpen(false)}
            handle={socialProfile.handle}
            displayName={socialProfile.displayName}
            avatarUrl={socialProfile.avatarUrl}
          />
          <ConnectionsModal
            open={listMode !== null}
            mode={listMode || "followers"}
            handle={socialProfile.handle}
            onClose={() => setListMode(null)}
          />
          <CloseFriendsModal open={closeFriendsOpen} onClose={() => setCloseFriendsOpen(false)} />
        </>
      )}
    </div>
  );
}

const button = "inline-flex min-h-9 flex-1 items-center justify-center rounded-lg bg-[var(--surface)] px-3 text-sm font-semibold text-paper hover:opacity-90 disabled:opacity-50";

function Count({ n, one, many }: { n: number | null; one: string; many: string }) {
  return (
    <p className="text-sm leading-tight">
      <span className="block text-lg font-semibold text-paper">{n == null ? "–" : n}</span>
      <span className="text-muted">{n === 1 ? one : many}</span>
    </p>
  );
}

function Avatar({ name, src, className }: { name: string; src?: string | null; className: string }) {
  const [broken, setBroken] = useState(false);
  return (
    <span className={"flex shrink-0 items-center justify-center rounded-full bg-gold p-0.5 " + className} aria-hidden="true">
      <span className="flex size-full items-center justify-center overflow-hidden rounded-full border-2 border-[var(--bg)] bg-input text-lg font-semibold text-paper">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {src && !broken ? <img src={src} alt="" className="size-full object-cover" onError={() => setBroken(true)} /> : name.trim().charAt(0).toUpperCase()}
      </span>
    </span>
  );
}

function ShareFallbackButton() {
  const [copied, setCopied] = useState(false);
  return (
    <button type="button" className={button} onClick={async () => {
      try {
        const r = await nativeShare({ title: "Azantix", text: "Azantix · Event tickets made in South Africa", url: window.location.origin + "/" });
        if (r === "copied") { setCopied(true); setTimeout(() => setCopied(false), 2000); }
      } catch { /* share cancelled */ }
    }}>{copied ? "Link copied" : "Share"}</button>
  );
}

function FollowAction({ profile, signedIn }: { profile: Suggestion; signedIn: boolean }) {
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const cls = "mt-2 inline-flex min-h-9 w-full items-center justify-center rounded-lg px-3 text-sm font-semibold " + (on ? "bg-[var(--surface)] text-paper" : "bg-gold text-ink");
  if (!signedIn) return <Link href={"/login?next=" + encodeURIComponent(safeNext("/tickets")) + "&reason=follow"} className={cls}>Follow</Link>;
  return (
    <button type="button" disabled={busy} aria-pressed={on} className={cls} onClick={async () => {
      setBusy(true);
      try {
        const res = await api<{ following: boolean }>("/api/v1/profiles/" + profile.kind + "/" + profile.id + "/follow", { method: on ? "DELETE" : "POST" });
        setOn(res.following);
      } catch { /* stays as it was */ } finally { setBusy(false); }
    }}>{on ? "Following" : "Follow"}</button>
  );
}

function TabButton({ active, onClick, label, children }: { active: boolean; onClick: () => void; label: string; children: React.ReactNode }) {
  return (
    <button type="button" role="tab" aria-selected={active} aria-label={label} onClick={onClick}
      className={"inline-flex min-h-11 items-center justify-center border-b-2 " + (active ? "border-paper text-paper" : "border-transparent text-muted")}>
      {children}
    </button>
  );
}

function SignInGrid({ text }: { text: string }) {
  return (
    <p className="px-6 py-8 text-center text-sm text-muted">{text} <Link href={LOGIN} className="font-semibold text-gold">Sign in</Link></p>
  );
}

function EmptyGrid({ icon, text, href, cta }: { icon: React.ReactNode; text: string; href: string; cta: string }) {
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-8 text-center">
      <span className="flex size-14 items-center justify-center rounded-full border-2 border-paper text-paper">{icon}</span>
      <p className="text-sm text-muted">{text}</p>
      <Link href={href} className="text-sm font-semibold text-gold">{cta}</Link>
    </div>
  );
}
