"use client";

import { InfiniteList } from "@/components/infinite-list";
import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Calendar, MessageCircle, Plus, Search, Send, Users } from "lucide-react";
import { getToken } from "@/lib/api";
import { searchPeople, type SocialProfile } from "@/lib/social";
import { fetchDmThreads, startDmThread, type DmThreadSummary } from "@/lib/social-phases";
import {
  fetchDmNotes,
  formatCompactChatDate,
  type DmNotesResponse,
  type NoteContact,
} from "@/lib/social-suite";
import { SocialAvatar } from "@/components/social-ui";
import { ChatTicks } from "@/components/chat-ticks";
import { ThoughtNoteModal } from "@/components/thought-note-modal";
import { parseMessageSellerQuery } from "@/lib/market-grid";
import { fetchBookingRequests, PREVIEW_BOOKING_REQUESTS, type BookingRequestItem } from "@/lib/booking-requests";
import { BookingRequestCard } from "@/components/booking-request-card";

const PREVIEW_NOTES: DmNotesResponse = {
  myNote: {
    userId: "me",
    handle: "sandile_za",
    displayName: "Sandile",
    avatarUrl: null,
    thoughtNote: null,
  },
  contacts: [
    { userId: "c1", handle: "bianca_m", displayName: "Bianca", thoughtNote: "Pretoria rooftop @ 7?" },
    { userId: "c2", handle: "takalani_n", displayName: "Takalani", thoughtNote: "Soundcheck done" },
    { userId: "c3", handle: "dennis_k", displayName: "Dennis", thoughtNote: null },
    { userId: "c4", handle: "mulalo_m", displayName: "Mulalo", thoughtNote: "Weekend groove" },
  ],
};

const PREVIEW_ACTIVE: DmThreadSummary[] = [
  {
    id: "t1",
    status: "ACTIVE",
    isIncomingRequest: false,
    peer: { userId: "u1", handle: "rebecca_d", displayName: "Rebecca Dhlamini" },
    lastMessage: "Hy unjani, are tickets for Saturday still available?",
    updatedAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
    unreadCount: 1,
    lastMessageMine: false,
  },
  {
    id: "t2",
    status: "ACTIVE",
    isIncomingRequest: false,
    peer: { userId: "u2", handle: "zenani_z", displayName: "Zenani Zan" },
    lastMessage: "Yes, see you at the gate.",
    updatedAt: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString(),
    unreadCount: 2,
    lastMessageMine: false,
  },
  {
    id: "t3",
    status: "ACTIVE",
    isIncomingRequest: false,
    peer: { userId: "u3", handle: "mulalo_m", displayName: "Mulalo Nosipho" },
    lastMessage: "It has been a minute, how are you?",
    updatedAt: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString(),
    unreadCount: 0,
    lastMessageMine: true,
    lastMessageTick: "READ",
  },
  {
    id: "t4",
    status: "ACTIVE",
    isIncomingRequest: false,
    peer: { userId: "u4", handle: "nathen_n", displayName: "Nathen Ndou" },
    lastMessage: "All in time my brother",
    updatedAt: new Date(Date.now() - 15 * 24 * 60 * 60 * 1000).toISOString(),
    unreadCount: 0,
    lastMessageMine: true,
    lastMessageTick: "DELIVERED",
  },
];

const PREVIEW_REQUESTS: DmThreadSummary[] = [
  {
    id: "r1",
    status: "REQUEST",
    isIncomingRequest: true,
    peer: { userId: "u5", handle: "hlehle_m", displayName: "Misshlehle Hlehle" },
    lastMessage: "Hi! Is the VIP table still open?",
    updatedAt: new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString(),
    unreadCount: 1,
    lastMessageMine: false,
  },
];

function MessagesInboxInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const isPreview = searchParams.get("preview") === "sample";

  const [authed, setAuthed] = useState<boolean | null>(isPreview ? true : null);
  const [tab, setTab] = useState<"messages" | "requests" | "bookings">("messages");
  const [bookingRequests, setBookingRequests] = useState<BookingRequestItem[]>(isPreview ? PREVIEW_BOOKING_REQUESTS : []);
  const [active, setActive] = useState<DmThreadSummary[]>(isPreview ? PREVIEW_ACTIVE : []);
  const [requests, setRequests] = useState<DmThreadSummary[]>(isPreview ? PREVIEW_REQUESTS : []);
  const [notes, setNotes] = useState<DmNotesResponse | null>(isPreview ? PREVIEW_NOTES : null);
  const [loading, setLoading] = useState(!isPreview);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SocialProfile[]>([]);
  const [sellerIntent, setSellerIntent] = useState(false);
  const [sellerError, setSellerError] = useState("");
  const [noteOpen, setNoteOpen] = useState(false);

  useEffect(() => {
    if (isPreview) return;
    const signedIn = !!getToken();
    setAuthed(signedIn);
    if (!signedIn) return;
    Promise.allSettled([fetchDmThreads(), fetchDmNotes(), fetchBookingRequests()])
      .then(([threadsRes, notesRes, bookingsRes]) => {
        if (threadsRes.status === "fulfilled") {
          setActive(threadsRes.value.active || []);
          setRequests(threadsRes.value.requests || []);
        }
        if (notesRes.status === "fulfilled") {
          setNotes(notesRes.value);
        }
        if (bookingsRes.status === "fulfilled") {
          setBookingRequests(bookingsRes.value.requests || []);
        }
      })
      .finally(() => setLoading(false));
  }, [isPreview]);

  useEffect(() => {
    if (isPreview || !query.trim()) {
      setResults([]);
      return;
    }
    const timer = setTimeout(() => {
      searchPeople(query, 10)
        .then((res) => setResults((res.people || []).filter((p) => !p.isSelf)))
        .catch(() => setResults([]));
    }, 180);
    return () => clearTimeout(timer);
  }, [query, isPreview]);

  // Message Seller from Market: /messages?to=@handle&about=Listing opens the chat with the seller
  // and pre-fills "Hi, is [Listing] still available?" in the composer (never sent automatically).
  useEffect(() => {
    if (isPreview || authed !== true) return;
    const intent = parseMessageSellerQuery(window.location.search);
    if (!intent) return;
    let live = true;
    setSellerIntent(true);
    startDmThread(intent.handle)
      .then((thread) => {
        if (live) router.replace("/messages/" + thread.id + "?draft=" + encodeURIComponent(intent.draft));
      })
      .catch(() => {
        if (!live) return;
        setSellerIntent(false);
        setSellerError("Could not open a chat with @" + intent.handle + " right now. Search for them above instead.");
        setQuery("@" + intent.handle);
      });
    return () => {
      live = false;
    };
  }, [authed, router, isPreview]);

  async function openChatWith(handle: string, existingThreadId?: string | null) {
    if (isPreview) return;
    if (existingThreadId) {
      router.push("/messages/" + existingThreadId);
      return;
    }
    try {
      const thread = await startDmThread(handle);
      router.push("/messages/" + thread.id);
    } catch {
      /* ignore */
    }
  }

  if (authed === false) {
    return (
      <div className="mx-auto max-w-lg space-y-4 px-4 py-8">
        <h1 className="font-display text-4xl">Messages</h1>
        <p className="text-sm text-muted">
          <Link
            href={"/login?next=" + encodeURIComponent("/messages" + (typeof window !== "undefined" ? window.location.search : ""))}
            className="font-semibold text-[var(--gold-text)] underline"
          >
            Sign in
          </Link>{" "}
          to message friends, sellers, and share events.
        </p>
      </div>
    );
  }

  const list = tab === "messages" ? active : requests;
  const pendingIncomingBookings = bookingRequests.filter((b) => b.direction === "INCOMING" && b.status === "PENDING");
  function handleBookingUpdated(updated: BookingRequestItem) {
    setBookingRequests((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
  }
  const myNote = notes?.myNote ?? null;
  const contacts: NoteContact[] = notes?.contacts ?? [];

  return (
    <div className="mx-auto max-w-lg space-y-4 px-4 pb-24 pt-2">
      <header className="flex items-center justify-between">
        <h1 className="font-display text-3xl tracking-tight text-paper">Messages</h1>
        <Link
          href="/squads"
          className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-line bg-[var(--surface)] px-3.5 text-xs font-semibold text-paper transition-colors hover:border-gold hover:text-[var(--gold-text)]"
        >
          <Users className="size-3.5 text-[var(--gold-text)]" aria-hidden="true" />
          <span>Squads</span>
        </Link>
      </header>

      {isPreview && (
        <div className="rounded-xl border border-gold/40 bg-gold/10 px-3 py-1.5 text-xs font-semibold text-[var(--gold-text)]">
          Preview sample — Azantix Messages with 24-hour notes strip
        </div>
      )}

      {sellerIntent && (
        <p className="rounded-xl border border-gold/40 bg-gold/10 px-3.5 py-2.5 text-xs font-medium text-[var(--gold-text)]">
          Opening chat with seller…
        </p>
      )}
      {sellerError && (
        <p className="rounded-xl border border-line bg-[var(--surface)] px-3.5 py-2.5 text-xs text-muted">{sellerError}</p>
      )}

      {/* Single-ring search bar */}
      <div className="relative">
        <div className="focus-shell flex items-center gap-2 rounded-full border border-line bg-[var(--surface)] px-4 py-2.5">
          <Search className="size-4 shrink-0 text-muted" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search people or start a chat…"
            aria-label="Search people to message"
            className="w-full bg-transparent text-sm text-paper placeholder:text-muted focus:outline-none"
          />
        </div>

        {results.length > 0 && (
          <ul className="mt-2 divide-y divide-line overflow-hidden rounded-2xl border border-line bg-[var(--card-bg)] shadow-lg">
            <InfiniteList as="li">
              {results.map((p) => (
              <li key={p.userId} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                <div className="flex min-w-0 items-center gap-2.5">
                  <SocialAvatar name={p.displayName} src={p.avatarUrl} size="sm" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-paper">{p.displayName}</p>
                    <p className="truncate text-xs text-muted">@{p.handle}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => openChatWith(p.handle)}
                  className="inline-flex min-h-8 items-center gap-1 rounded-full bg-action px-3 text-xs font-semibold text-action-fg hover:bg-action-hover"
                >
                  <Send className="size-3" aria-hidden="true" />
                  <span>Message</span>
                </button>
              </li>
            ))}
            </InfiniteList>
          </ul>
        )}
      </div>

      {/* Horizontal People & 24-Hour Notes Strip */}
      <section aria-label="Notes and contacts" className="-mx-4 overflow-x-auto px-4 pb-1">
        <div className="flex items-end gap-4">
          {/* Current user note tile */}
          <button
            type="button"
            onClick={() => setNoteOpen(true)}
            className="group flex w-[76px] shrink-0 flex-col items-center text-center"
          >
            <span className="relative z-10 -mb-2.5 max-w-[82px] truncate rounded-2xl border border-line bg-[var(--card-bg)] px-2.5 py-1 text-[11px] font-medium text-paper shadow-md transition-colors group-hover:border-gold">
              {myNote?.thoughtNote ? myNote.thoughtNote : "Post a note…"}
            </span>
            <div className="relative">
              <div className="rounded-full border-2 border-gold/60 p-[2px]">
                <SocialAvatar name={myNote?.displayName || "You"} src={myNote?.avatarUrl} size="md" />
              </div>
              <span
                aria-hidden="true"
                className="absolute -bottom-0.5 -right-0.5 flex size-5 items-center justify-center rounded-full border-2 border-page bg-gold text-ink"
              >
                <Plus className="size-3 stroke-[3]" />
              </span>
            </div>
            <span className="mt-1.5 w-full truncate text-xs font-medium text-muted">Your note</span>
          </button>

          {/* Followed / DM contacts with active 24h notes first */}
          {contacts.map((c) => {
            const firstName = (c.displayName || c.handle).split(" ")[0];
            return (
              <button
                key={c.userId}
                type="button"
                onClick={() => openChatWith(c.handle, c.threadId)}
                className="group flex w-[76px] shrink-0 flex-col items-center text-center"
              >
                {c.thoughtNote ? (
                  <span className="relative z-10 -mb-2.5 max-w-[86px] truncate rounded-2xl border border-gold/40 bg-[var(--card-bg)] px-2.5 py-1 text-[11px] font-medium text-paper shadow-md">
                    {c.thoughtNote}
                  </span>
                ) : (
                  <span className="h-4" aria-hidden="true" />
                )}
                <div className="relative">
                  <div className={c.thoughtNote ? "rounded-full border-2 border-gold p-[2px]" : "rounded-full border border-line p-[2px]"}>
                    <SocialAvatar name={c.displayName || c.handle} src={c.avatarUrl} size="md" />
                  </div>
                </div>
                <span className="mt-1.5 w-full truncate text-xs font-medium text-paper/90 group-hover:text-[var(--gold-text)]">
                  {firstName}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Compact Booking Requests strip when there are pending incoming requests */}
      {pendingIncomingBookings.length > 0 && tab !== "bookings" && (
        <section aria-label="Pending booking requests" className="space-y-2.5 rounded-2xl border border-[#059669]/35 bg-[#059669]/8 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Calendar className="size-4 text-[#059669] dark:text-[#34d399]" aria-hidden="true" />
              <h2 className="text-xs font-bold uppercase tracking-[0.12em] text-paper">
                Booking requests ({pendingIncomingBookings.length})
              </h2>
            </div>
            {bookingRequests.length > 1 && (
              <button
                type="button"
                onClick={() => setTab("bookings")}
                className="text-xs font-semibold text-[var(--gold-text)] hover:underline"
              >
                View all ({bookingRequests.length})
              </button>
            )}
          </div>
          <div className="space-y-2.5">
            {pendingIncomingBookings.slice(0, 2).map((req) => (
              <BookingRequestCard
                key={req.id}
                request={req}
                showChatLink
                previewOnly={isPreview}
                onUpdated={handleBookingUpdated}
              />
            ))}
          </div>
        </section>
      )}

      {/* Tabs: Chats / Message requests / Bookings */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setTab("messages")}
          className={"min-h-9 rounded-full px-4 text-xs font-semibold transition-colors " + (tab === "messages" ? "bg-gold text-ink" : "border border-line bg-[var(--surface)] text-paper hover:border-gold")}
        >
          Chats {active.length > 0 ? "(" + active.length + ")" : ""}
        </button>
        <button
          type="button"
          onClick={() => setTab("requests")}
          className={"inline-flex min-h-9 items-center gap-1.5 rounded-full px-4 text-xs font-semibold transition-colors " + (tab === "requests" ? "bg-gold text-ink" : "border border-line bg-[var(--surface)] text-paper hover:border-gold")}
        >
          <span>Message requests</span>
          {requests.length > 0 && (
            <span className="rounded-full bg-gold/20 px-1.5 py-0.5 text-[10px] font-bold text-[var(--gold-text)]">
              {requests.length}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setTab("bookings")}
          className={"inline-flex min-h-9 items-center gap-1.5 rounded-full px-4 text-xs font-semibold transition-colors " + (tab === "bookings" ? "bg-gold text-ink" : "border border-line bg-[var(--surface)] text-paper hover:border-gold")}
        >
          <span>Bookings</span>
          {bookingRequests.length > 0 && (
            <span className="rounded-full bg-[#059669]/20 px-1.5 py-0.5 text-[10px] font-bold text-[#047857] dark:text-[#34d399]">
              {bookingRequests.length}
            </span>
          )}
        </button>
      </div>

      {/* Chat List / Bookings List */}
      {tab === "bookings" ? (
        loading ? (
          <p className="py-6 text-sm text-muted">Loading booking requests…</p>
        ) : bookingRequests.length === 0 ? (
          <div className="rounded-2xl border border-line bg-[var(--surface)] p-6 text-center">
            <Calendar className="mx-auto size-7 text-[var(--gold-text)]" aria-hidden="true" />
            <p className="mt-2 font-semibold text-paper">No booking or quote requests yet</p>
            <p className="mt-1 text-xs text-muted">
              Tap Request a quote on any Service or Shop storefront to start a booking here.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            <InfiniteList>
              {bookingRequests.map((req) => (
              <BookingRequestCard
                key={req.id}
                request={req}
                showChatLink
                previewOnly={isPreview}
                onUpdated={handleBookingUpdated}
              />
            ))}
            </InfiniteList>
          </div>
        )
      ) : loading ? (
        <p className="py-6 text-sm text-muted">Loading conversations…</p>
      ) : list.length === 0 ? (
        <div className="rounded-2xl border border-line bg-[var(--surface)] p-6 text-center">
          <MessageCircle className="mx-auto size-7 text-[var(--gold-text)]" aria-hidden="true" />
          <p className="mt-2 font-semibold text-paper">
            {tab === "messages" ? "No conversations yet" : "No message requests"}
          </p>
          <p className="mt-1 text-xs text-muted">
            {tab === "messages"
              ? "Search for a friend or tap Message Seller on Market to start chatting."
              : "Messages from people you do not follow back will appear here first."}
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-line/60">
          <InfiniteList as="li">
            {list.map((t) => {
            const unread = t.unreadCount > 0;
            return (
              <li key={t.id}>
                <Link
                  href={isPreview ? "#" : "/messages/" + t.id}
                  onClick={(e) => isPreview && e.preventDefault()}
                  className="flex items-center gap-3.5 py-3 transition-colors hover:opacity-90"
                >
                  <SocialAvatar name={t.peer.displayName} src={t.peer.avatarUrl} size="md" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className={"truncate text-[15px] " + (unread ? "font-bold text-paper" : "font-semibold text-paper/95")}>
                        {t.peer.displayName}
                      </p>
                      <span className={"shrink-0 text-xs " + (unread ? "font-semibold text-[var(--gold-text)]" : "text-muted")}>
                        {formatCompactChatDate(t.updatedAt)}
                      </span>
                    </div>
                    <div className="mt-0.5 flex items-center justify-between gap-2">
                      <p className={"flex min-w-0 items-center gap-1 truncate text-sm " + (unread ? "font-semibold text-paper" : "text-muted")}>
                        {t.lastMessageMine && t.lastMessageTick && <ChatTicks state={t.lastMessageTick} />}
                        <span className="truncate">
                          {t.lastMessageMine ? "You: " + (t.lastMessage || "Shared an event") : (t.lastMessage || "Shared an event")}
                        </span>
                      </p>
                      {unread && (
                        <span
                          aria-label={t.unreadCount + " unread"}
                          className="size-2.5 shrink-0 rounded-full bg-action"
                        />
                      )}
                    </div>
                  </div>
                </Link>
              </li>
            );
          })}
          </InfiniteList>
        </ul>
      )}

      {/* Inline Message Requests preview row when on main Chats tab */}
      {tab === "messages" && requests.length > 0 && (
        <button
          type="button"
          onClick={() => setTab("requests")}
          className="flex w-full items-center gap-3.5 rounded-2xl border border-line bg-[var(--surface)]/70 p-3 text-left transition-colors hover:border-gold"
        >
          <SocialAvatar name={requests[0].peer.displayName} src={requests[0].peer.avatarUrl} size="sm" />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--gold-text)]">
              Message request{requests.length > 1 ? "s (" + requests.length + ")" : ""}
            </p>
            <p className="truncate text-sm font-semibold text-paper">{requests[0].peer.displayName}</p>
          </div>
          <span className="size-2.5 shrink-0 rounded-full bg-action" aria-hidden="true" />
        </button>
      )}

      <ThoughtNoteModal
        open={noteOpen}
        initialNote={myNote?.thoughtNote}
        previewOnly={isPreview}
        onClose={() => setNoteOpen(false)}
        onSaved={(thoughtNote, thoughtUpdatedAt) =>
          setNotes((prev) =>
            prev
              ? { ...prev, myNote: { ...prev.myNote, thoughtNote, thoughtUpdatedAt } }
              : {
                  myNote: {
                    userId: "me",
                    handle: "you",
                    displayName: "You",
                    thoughtNote,
                    thoughtUpdatedAt,
                  },
                  contacts: [],
                },
          )
        }
      />
    </div>
  );
}

export default function MessagesInboxPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-lg px-4 py-8 text-sm text-muted">Loading messages…</div>}>
      <MessagesInboxInner />
    </Suspense>
  );
}
