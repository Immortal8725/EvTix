"use client";

import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Calendar, Send } from "lucide-react";
import { toast } from "sonner";
import { when } from "@/lib/api";
import {
  acceptDmRequest,
  declineDmRequest,
  fetchDmThread,
  sendDmMessage,
  type DmMessage,
  type DmThreadDetail,
} from "@/lib/social-phases";
import {
  fetchBookingRequests,
  PREVIEW_BOOKING_REQUESTS,
  type BookingRequestItem,
} from "@/lib/booking-requests";
import { SocialAvatar } from "@/components/social-ui";
import { ChatText, SharedEventPreview } from "@/components/social-phases-ui";
import { OutgoingTicks } from "@/components/chat-ticks";
import { BookingRequestCard } from "@/components/booking-request-card";
import { readDraftParam } from "@/lib/market-grid";

const PREVIEW_THREAD: DmThreadDetail = {
  id: "t1",
  status: "ACTIVE",
  isIncomingRequest: false,
  peer: {
    userId: "u1",
    handle: "rebecca_d",
    displayName: "Rebecca Dhlamini",
    avatarUrl: null,
  },
  messages: [
    {
      id: "m1",
      senderId: "u1",
      senderHandle: "rebecca_d",
      senderName: "Rebecca Dhlamini",
      isMine: false,
      body: "Quote request for Full-Day Event Photography & Reels (Kasi Lens Studio)\nDate: 16 Jan 2027\nCity: Johannesburg\nBudget: R4 500\nNotes: 21st birthday rooftop celebration in Maboneng, 90 guests, 14:00 to 21:00.",
      createdAt: new Date(Date.now() - 45 * 60 * 1000).toISOString(),
    },
    {
      id: "m2",
      senderId: "me",
      senderHandle: "sandile_za",
      senderName: "Sandile",
      isMine: true,
      body: "Sharp Rebecca! Let me confirm the crew schedule and accept your quote right here.",
      createdAt: new Date(Date.now() - 20 * 60 * 1000).toISOString(),
      tickState: "READ",
    },
  ],
};

function MessageThreadInner() {
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const threadId = typeof params?.id === "string" ? params.id : "";
  const isPreview = searchParams.get("preview") === "sample";

  const [thread, setThread] = useState<DmThreadDetail | null>(isPreview ? PREVIEW_THREAD : null);
  const [bookings, setBookings] = useState<BookingRequestItem[]>(
    isPreview ? PREVIEW_BOOKING_REQUESTS.filter((b) => b.threadId === "t1") : [],
  );
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (isPreview || !threadId) return;
    fetchDmThread(threadId).then(setThread).catch(() => setThread(null));
  }, [threadId, isPreview]);

  useEffect(() => {
    if (isPreview || !thread?.peer?.userId) return;
    fetchBookingRequests({ peerUserId: thread.peer.userId })
      .then((res) => setBookings(res.requests || []))
      .catch(() => {});
  }, [thread?.peer?.userId, isPreview]);

  // Message Seller prefill: ?draft= fills the composer once, so the buyer can edit before sending.
  useEffect(() => {
    const draftParam = readDraftParam(window.location.search);
    if (draftParam) setDraft((cur) => cur || draftParam);
  }, [threadId]);

  // Keep ticks current: re-read the thread quietly so delivered ticks turn gold once the other person reads.
  useEffect(() => {
    if (isPreview || !threadId) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      fetchDmThread(threadId)
        .then((fresh) =>
          setThread((prev) =>
            prev ? { ...fresh, messages: [...fresh.messages, ...prev.messages.filter((m) => m.pending)] } : fresh,
          ),
        )
        .catch(() => {});
    }, 8000);
    return () => window.clearInterval(timer);
  }, [threadId, isPreview]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!draft.trim() || !thread) return;
    const body = draft.trim();
    const pendingId = "pending-" + Date.now();
    const optimistic: DmMessage = {
      id: pendingId,
      senderId: "",
      senderHandle: "",
      senderName: "",
      isMine: true,
      body,
      createdAt: new Date().toISOString(),
      pending: !isPreview,
      tickState: isPreview ? "DELIVERED" : null,
    };
    setThread((prev) => (prev ? { ...prev, messages: [...prev.messages, optimistic] } : prev));
    setDraft("");
    if (isPreview) return;

    setSending(true);
    try {
      const updated = await sendDmMessage(thread.id, { body });
      setThread((prev) => ({
        ...updated,
        messages: [...updated.messages, ...(prev?.messages.filter((m) => m.pending && m.id !== pendingId) ?? [])],
      }));
    } catch (err) {
      setThread((prev) => (prev ? { ...prev, messages: prev.messages.filter((m) => m.id !== pendingId) } : prev));
      setDraft((cur) => cur || body);
      toast.error((err as Error).message || "Could not send message.");
    } finally {
      setSending(false);
    }
  }

  async function handleAccept() {
    if (!thread || isPreview) return;
    try {
      const updated = await acceptDmRequest(thread.id);
      setThread(updated);
      toast.success("Message request accepted");
    } catch {
      /* ignore */
    }
  }

  async function handleDecline() {
    if (!thread || isPreview) return;
    try {
      await declineDmRequest(thread.id);
      router.push("/messages");
    } catch {
      /* ignore */
    }
  }

  function handleBookingUpdated(updated: BookingRequestItem) {
    setBookings((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
    if (!isPreview && threadId) {
      fetchDmThread(threadId).then(setThread).catch(() => {});
    }
  }

  if (!thread) {
    return <p className="py-10 text-center text-sm text-muted">Loading conversation…</p>;
  }

  return (
    <div className="mx-auto flex max-w-lg flex-col gap-4 pb-24">
      <header className="flex items-center gap-3 border-b border-line pb-3">
        <Link
          href={isPreview ? "/messages?preview=sample" : "/messages"}
          aria-label="Back to messages"
          className="inline-flex size-9 items-center justify-center rounded-full bg-[var(--surface)] text-paper"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
        </Link>
        <Link href={"/u/" + encodeURIComponent(thread.peer.handle)} className="flex min-w-0 flex-1 items-center gap-2.5">
          <SocialAvatar name={thread.peer.displayName} src={thread.peer.avatarUrl} size="sm" />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-paper">{thread.peer.displayName}</p>
            <p className="truncate text-xs text-muted">@{thread.peer.handle}</p>
          </div>
        </Link>
      </header>

      {thread.isIncomingRequest && (
        <div className="rounded-2xl border border-gold/40 bg-[var(--surface)] p-4">
          <p className="text-sm font-semibold text-paper">Message request from @{thread.peer.handle}</p>
          <p className="mt-0.5 text-xs text-muted">Accept to move this chat to your Messages inbox.</p>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={handleAccept}
              className="inline-flex min-h-9 flex-1 items-center justify-center rounded-lg bg-action text-xs font-semibold text-action-fg"
            >
              Accept
            </button>
            <button
              type="button"
              onClick={handleDecline}
              className="inline-flex min-h-9 flex-1 items-center justify-center rounded-lg border border-line bg-[var(--card-bg)] text-xs font-semibold text-paper"
            >
              Decline
            </button>
          </div>
        </div>
      )}

      {bookings.length > 0 && (
        <section aria-label="Booking and quote requests" className="space-y-2.5">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">
            <Calendar className="size-3.5 text-[var(--gold-text)]" aria-hidden="true" />
            <span>Booking &amp; quote requests</span>
          </div>
          {bookings.slice(0, 3).map((req) => (
            <BookingRequestCard
              key={req.id}
              request={req}
              previewOnly={isPreview}
              onUpdated={handleBookingUpdated}
            />
          ))}
        </section>
      )}

      <div className="space-y-3">
        {thread.messages.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted">Start the conversation with @{thread.peer.handle}.</p>
        ) : (
          thread.messages.map((m) => (
            <div key={m.id} className={"flex flex-col " + (m.isMine ? "items-end" : "items-start")}>
              <div
                className={
                  "max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm " +
                  (m.isMine ? "bg-gold text-ink" : "border border-line bg-[var(--card-bg)] text-paper")
                }
              >
                {m.body ? (
                  <p className="whitespace-pre-wrap">
                    <ChatText text={m.body} mentions={!m.isMine} />
                  </p>
                ) : null}
                {m.sharedEvent && <SharedEventPreview card={m.sharedEvent} />}
              </div>
              <span className="mt-1 inline-flex items-center gap-1 px-1 text-[10px] text-muted">
                <span>{when(m.createdAt)}</span>
                <OutgoingTicks message={m} />
              </span>
            </div>
          ))
        )}
      </div>

      <form onSubmit={submit} className="flex gap-2 border-t border-line pt-3">
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          maxLength={1000}
          placeholder="Message…"
          className="min-h-11 flex-1 rounded-full border border-line bg-input px-4 text-sm text-paper placeholder:text-muted focus:border-gold focus:outline-none"
        />
        <button
          type="submit"
          disabled={sending || !draft.trim()}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-action px-4 text-sm font-semibold text-action-fg disabled:opacity-50"
        >
          <Send className="size-4" aria-hidden="true" />
          <span>Send</span>
        </button>
      </form>
    </div>
  );
}

export default function MessageThreadPage() {
  return (
    <Suspense fallback={<p className="py-10 text-center text-sm text-muted">Loading conversation…</p>}>
      <MessageThreadInner />
    </Suspense>
  );
}
