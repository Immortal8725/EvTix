"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { MessageCircle, Search, Send, Users } from "lucide-react";
import { getToken, when } from "@/lib/api";
import { searchPeople, type SocialProfile } from "@/lib/social";
import { fetchDmThreads, startDmThread, type DmThreadSummary } from "@/lib/social-phases";
import { SocialAvatar } from "@/components/social-ui";
import { ChatTicks } from "@/components/chat-ticks";
import { parseMessageSellerQuery } from "@/lib/market-grid";

export default function MessagesInboxPage() {
  const router = useRouter();
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [tab, setTab] = useState<"messages" | "requests">("messages");
  const [active, setActive] = useState<DmThreadSummary[]>([]);
  const [requests, setRequests] = useState<DmThreadSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SocialProfile[]>([]);
  const [sellerIntent, setSellerIntent] = useState(false);
  const [sellerError, setSellerError] = useState("");

  useEffect(() => {
    const signedIn = !!getToken();
    setAuthed(signedIn);
    if (!signedIn) return;
    fetchDmThreads()
      .then((res) => {
        setActive(res.active || []);
        setRequests(res.requests || []);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!query.trim()) {
      setResults([]);
      return;
    }
    const timer = setTimeout(() => {
      searchPeople(query, 10)
        .then((res) => setResults((res.people || []).filter((p) => !p.isSelf)))
        .catch(() => setResults([]));
    }, 180);
    return () => clearTimeout(timer);
  }, [query]);

  // Message Seller from Market: /messages?to=@handle&about=Listing opens the chat with the seller
  // and pre-fills "Hi, is [Listing] still available?" in the composer (never sent automatically).
  useEffect(() => {
    if (authed !== true) return;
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
  }, [authed, router]);

  async function openChatWith(handle: string) {
    try {
      const thread = await startDmThread(handle);
      router.push("/messages/" + thread.id);
    } catch {
      /* ignore */
    }
  }

  if (authed === false) {
    return (
      <div className="mx-auto max-w-lg space-y-4">
        <h1 className="font-display text-4xl">Messages</h1>
        <p><Link href={"/login?next=" + encodeURIComponent("/messages" + (typeof window !== "undefined" ? window.location.search : ""))} className="font-semibold text-gold underline">Sign in</Link> to message friends and share events.</p>
      </div>
    );
  }

  const list = tab === "messages" ? active : requests;

  return (
    <div className="mx-auto max-w-lg space-y-5">
      <header className="flex items-center justify-between">
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-muted">Direct</p>
          <h1 className="font-display text-4xl">Messages</h1>
        </div>
        <Link href="/squads" className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-[var(--surface)] px-3 text-xs font-semibold text-paper hover:text-gold">
          <Users className="size-3.5 text-gold" aria-hidden="true" />
          <span>Squads</span>
        </Link>
      </header>

      <label className="focus-shell flex min-h-11 items-center gap-2 rounded-xl bg-input px-3 text-muted focus-within:ring-2 focus-within:ring-gold">
        <Search className="size-4 shrink-0" aria-hidden="true" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Start a new chat by name or @handle"
          className="min-h-11 w-full bg-transparent text-sm text-paper placeholder:text-muted focus:outline-none"
        />
      </label>

      {sellerIntent && (
        <p role="status" className="rounded-xl border border-gold/40 bg-gold/10 px-3.5 py-2 text-sm font-semibold text-[var(--gold-text)]">
          Opening your chat with the seller…
        </p>
      )}
      {sellerError && (
        <p role="alert" className="rounded-xl border border-danger/40 bg-danger/10 px-3.5 py-2 text-sm text-danger">{sellerError}</p>
      )}

      {results.length > 0 && (
        <ul className="divide-y divide-line rounded-2xl border border-line bg-[var(--card-bg)] px-3">
          {results.map((p) => (
            <li key={p.userId} className="flex items-center justify-between gap-3 py-2.5">
              <div className="flex min-w-0 items-center gap-2.5">
                <SocialAvatar name={p.displayName} src={p.avatarUrl} size="sm" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-paper">{p.displayName}</p>
                  <p className="truncate text-xs text-muted">@{p.handle}{p.isFriend ? " · Friend" : ""}</p>
                </div>
              </div>
              <button type="button" onClick={() => openChatWith(p.handle)} className="inline-flex min-h-8 items-center gap-1 rounded-lg bg-gold px-3 text-xs font-semibold text-ink">
                <Send className="size-3" />
                <span>Chat</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <div role="tablist" className="grid grid-cols-2 rounded-xl bg-[var(--surface)] p-1">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "messages"}
          onClick={() => setTab("messages")}
          className={"min-h-9 rounded-lg text-sm font-semibold " + (tab === "messages" ? "bg-gold text-ink" : "text-muted")}
        >
          Messages ({active.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "requests"}
          onClick={() => setTab("requests")}
          className={"min-h-9 rounded-lg text-sm font-semibold " + (tab === "requests" ? "bg-gold text-ink" : "text-muted")}
        >
          Requests {requests.length > 0 ? `(${requests.length})` : ""}
        </button>
      </div>

      {loading ? (
        <p className="py-6 text-center text-sm text-muted">Loading conversations…</p>
      ) : list.length === 0 ? (
        <div className="rounded-2xl border border-line bg-[var(--card-bg)] p-8 text-center">
          <MessageCircle className="mx-auto size-7 text-gold" aria-hidden="true" />
          <p className="mt-2 text-sm font-semibold text-paper">
            {tab === "messages" ? "No messages yet" : "No message requests"}
          </p>
          <p className="mt-1 text-xs text-muted">
            {tab === "messages"
              ? "Search for a @handle above or tap Send on any event to share it with a friend."
              : "Messages from people who aren't mutual friends yet land here."}
          </p>
        </div>
      ) : (
        <ul className="space-y-2">
          {list.map((t) => (
            <li key={t.id}>
              <Link href={"/messages/" + t.id} className="card flex items-center gap-3 p-3.5 transition-colors hover:border-gold">
                <SocialAvatar name={t.peer.displayName} src={t.peer.avatarUrl} size="md" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-sm font-semibold text-paper">{t.peer.displayName}</p>
                    {t.updatedAt && <span className="shrink-0 text-[11px] text-muted">{when(t.updatedAt)}</span>}
                  </div>
                  <p className="truncate text-xs text-muted">@{t.peer.handle}</p>
                  <p className="mt-0.5 flex items-center gap-1 text-xs text-paper/80">
                    {t.lastMessageMine && t.lastMessageTick ? <ChatTicks state={t.lastMessageTick} /> : null}
                    <span className="truncate">{t.lastMessage || "Say hello…"}</span>
                  </p>
                </div>
                {t.unreadCount > 0 && (
                  <span className="flex min-w-6 items-center justify-center rounded-full bg-gold px-1.5 py-0.5 text-[11px] font-bold text-ink">
                    {t.unreadCount}
                  </span>
                )}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
