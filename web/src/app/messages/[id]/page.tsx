"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowLeft, Send } from "lucide-react";
import { toast } from "sonner";
import { when } from "@/lib/api";
import { acceptDmRequest, declineDmRequest, fetchDmThread, sendDmMessage, type DmThreadDetail } from "@/lib/social-phases";
import { SocialAvatar } from "@/components/social-ui";
import { ChatText, MentionText, SharedEventPreview } from "@/components/social-phases-ui";
import { OutgoingTicks } from "@/components/chat-ticks";
import type { DmMessage } from "@/lib/social-phases";
import { readDraftParam } from "@/lib/market-grid";

export default function MessageThreadPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const threadId = typeof params?.id === "string" ? params.id : "";

  const [thread, setThread] = useState<DmThreadDetail | null>(null);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (!threadId) return;
    fetchDmThread(threadId).then(setThread).catch(() => setThread(null));
  }, [threadId]);

  // Message Seller prefill: ?draft= fills the composer once, so the buyer can edit before sending.
  useEffect(() => {
    const draft = readDraftParam(window.location.search);
    if (draft) setDraft((cur) => cur || draft);
  }, [threadId]);

  // Keep ticks current: re-read the thread quietly so delivered ticks turn gold once the other person reads.
  useEffect(() => {
    if (!threadId) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      fetchDmThread(threadId).then((fresh) => setThread((prev) => (prev ? { ...fresh, messages: [...fresh.messages, ...prev.messages.filter((m) => m.pending)] } : fresh))).catch(() => {});
    }, 8000);
    return () => window.clearInterval(timer);
  }, [threadId]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!draft.trim() || !thread) return;
    const body = draft.trim();
    const pendingId = "pending-" + Date.now();
    // Optimistic bubble with one muted tick until the server confirms the send.
    const optimistic: DmMessage = {
      id: pendingId,
      senderId: "",
      senderHandle: "",
      senderName: "",
      isMine: true,
      body,
      createdAt: new Date().toISOString(),
      pending: true,
    };
    setThread((prev) => (prev ? { ...prev, messages: [...prev.messages, optimistic] } : prev));
    setDraft("");
    setSending(true);
    try {
      const updated = await sendDmMessage(thread.id, { body });
      setThread((prev) => ({ ...updated, messages: [...updated.messages, ...(prev?.messages.filter((m) => m.pending && m.id !== pendingId) ?? [])] }));
    } catch (err) {
      setThread((prev) => (prev ? { ...prev, messages: prev.messages.filter((m) => m.id !== pendingId) } : prev));
      setDraft((cur) => cur || body);
      toast.error((err as Error).message || "Could not send message.");
    } finally {
      setSending(false);
    }
  }

  async function handleAccept() {
    if (!thread) return;
    try {
      const updated = await acceptDmRequest(thread.id);
      setThread(updated);
      toast.success("Message request accepted");
    } catch { /* ignore */ }
  }

  async function handleDecline() {
    if (!thread) return;
    try {
      await declineDmRequest(thread.id);
      router.push("/messages");
    } catch { /* ignore */ }
  }

  if (!thread) {
    return <p className="py-10 text-center text-sm text-muted">Loading conversation…</p>;
  }

  return (
    <div className="mx-auto flex max-w-lg flex-col gap-4">
      <header className="flex items-center gap-3 border-b border-line pb-3">
        <Link href="/messages" aria-label="Back to messages" className="inline-flex size-9 items-center justify-center rounded-full bg-[var(--surface)] text-paper">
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
            <button type="button" onClick={handleAccept} className="inline-flex min-h-9 flex-1 items-center justify-center rounded-lg bg-action text-xs font-semibold text-action-fg">
              Accept
            </button>
            <button type="button" onClick={handleDecline} className="inline-flex min-h-9 flex-1 items-center justify-center rounded-lg border border-line bg-[var(--card-bg)] text-xs font-semibold text-paper">
              Decline
            </button>
          </div>
        </div>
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
        <button type="submit" disabled={sending || !draft.trim()} className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-action px-4 text-sm font-semibold text-action-fg disabled:opacity-50">
          <Send className="size-4" aria-hidden="true" />
          <span>Send</span>
        </button>
      </form>
    </div>
  );
}
