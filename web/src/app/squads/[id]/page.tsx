"use client";

import { InfiniteList } from "@/components/infinite-list";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowLeft, BarChart3, Check, Copy, MessageCircle, Plus, Send, UserPlus, Users } from "lucide-react";
import { toast } from "sonner";
import { when } from "@/lib/api";
import { whatsAppHref } from "@/lib/share";
import {
  createSquadPoll,
  fetchSquad,
  inviteToSquad,
  postSquadMessage,
  rsvpLabel,
  squadJoinUrl,
  updateSquadRsvp,
  voteSquadPoll,
  type RsvpStatus,
  type SquadDetail,
} from "@/lib/social-phases";
import { SocialAvatar } from "@/components/social-ui";
import { OutgoingTicks } from "@/components/chat-ticks";
import type { DmMessage } from "@/lib/social-phases";
import { ChatText, MentionText, SharedEventPreview } from "@/components/social-phases-ui";

export default function SquadRoomPage() {
  const params = useParams<{ id: string }>();
  const squadId = typeof params?.id === "string" ? params.id : "";

  const [squad, setSquad] = useState<SquadDetail | null>(null);
  const [tab, setTab] = useState<"chat" | "poll" | "crew">("chat");
  const [draft, setDraft] = useState("");
  const [inviteHandle, setInviteHandle] = useState("");
  const [copied, setCopied] = useState(false);

  // Poll creation state
  const [pollQuestion, setPollQuestion] = useState("");
  const [opt1, setOpt1] = useState("");
  const [opt2, setOpt2] = useState("");
  const [opt3, setOpt3] = useState("");

  useEffect(() => {
    if (!squadId) return;
    fetchSquad(squadId).then(setSquad).catch(() => setSquad(null));
  }, [squadId]);

  if (!squad) {
    return <p className="py-10 text-center text-sm text-muted">Loading squad…</p>;
  }

  const joinUrl = squadJoinUrl(squad.inviteCode);
  const waText = `Join our Azantix squad "${squad.name}" to plan the night and vote on events:
${joinUrl}`;

  async function setRsvp(status: RsvpStatus) {
    if (!squad) return;
    try {
      await updateSquadRsvp(squad.id, status);
      setSquad((prev) =>
        prev
          ? {
              ...prev,
              myRsvp: status,
              members: prev.members.map((m) => (m.rsvpStatus === prev.myRsvp ? { ...m, rsvpStatus: status } : m)),
            }
          : prev,
      );
      const fresh = await fetchSquad(squad.id);
      setSquad(fresh);
      toast.success("RSVP updated to " + rsvpLabel(status));
    } catch (e) {
      toast.error((e as Error).message || "Could not update RSVP.");
    }
  }

  async function sendChat(e: React.FormEvent) {
    e.preventDefault();
    if (!draft.trim() || !squad) return;
    const body = draft.trim();
    const pendingId = "pending-" + Date.now();
    // Optimistic bubble with one muted tick until the server confirms the send.
    const optimistic: DmMessage = { id: pendingId, senderId: "", senderHandle: "", senderName: "", isMine: true, body, createdAt: new Date().toISOString(), pending: true };
    setSquad((prev) => (prev ? { ...prev, messages: [...prev.messages, optimistic] } : prev));
    setDraft("");
    try {
      const res = await postSquadMessage(squad.id, { body });
      setSquad((prev) => (prev ? { ...prev, messages: [...res.messages, ...prev.messages.filter((m) => m.pending && m.id !== pendingId)] } : prev));
    } catch (err) {
      setSquad((prev) => (prev ? { ...prev, messages: prev.messages.filter((m) => m.id !== pendingId) } : prev));
      setDraft((cur) => cur || body);
      toast.error((err as Error).message || "Could not send message.");
    }
  }

  async function submitPoll(e: React.FormEvent) {
    e.preventDefault();
    if (!squad) return;
    const options = [opt1, opt2, opt3].map((v) => v.trim()).filter(Boolean).map((label) => ({ label }));
    if (options.length < 2) {
      toast.error("Add at least two poll options.");
      return;
    }
    try {
      const res = await createSquadPoll(squad.id, { question: pollQuestion.trim(), options });
      setSquad((prev) => (prev ? { ...prev, polls: res.polls } : prev));
      setPollQuestion("");
      setOpt1("");
      setOpt2("");
      setOpt3("");
      toast.success("Poll created");
    } catch (err) {
      toast.error((err as Error).message || "Could not create poll.");
    }
  }

  async function castVote(pollId: string, optionId: string) {
    if (!squad) return;
    try {
      const res = await voteSquadPoll(squad.id, pollId, optionId);
      setSquad((prev) => (prev ? { ...prev, polls: res.polls } : prev));
    } catch (err) {
      toast.error((err as Error).message || "Could not record vote.");
    }
  }

  async function inviteFriend(e: React.FormEvent) {
    e.preventDefault();
    if (!inviteHandle.trim() || !squad) return;
    try {
      const updated = await inviteToSquad(squad.id, inviteHandle.trim());
      setSquad(updated);
      setInviteHandle("");
      toast.success("Added to squad");
    } catch (err) {
      toast.error((err as Error).message || "Could not invite that handle.");
    }
  }

  async function copyInvite() {
    try {
      await navigator.clipboard.writeText(joinUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch { /* ignore */ }
  }

  return (
    <div className="mx-auto max-w-lg space-y-4">
      <header className="space-y-3 border-b border-line pb-4">
        <div className="flex items-center gap-3">
          <Link href="/squads" aria-label="Back to squads" className="inline-flex size-9 items-center justify-center rounded-full bg-[var(--surface)] text-paper">
            <ArrowLeft className="size-4" aria-hidden="true" />
          </Link>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-lg font-semibold text-paper">{squad.name}</h1>
            <p className="truncate text-xs text-muted">
              {squad.members.length} {squad.members.length === 1 ? "member" : "members"} · Code {squad.inviteCode}
            </p>
          </div>
        </div>

        {squad.event && (
          <Link href={"/events/" + encodeURIComponent(squad.event.slug)} className="block rounded-xl border border-gold/30 bg-[var(--surface)] p-3 hover:border-gold">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-gold">Linked event</p>
            <p className="text-sm font-semibold text-paper">{squad.event.title}</p>
            {squad.event.startDateTime && <p className="text-xs text-muted">{when(squad.event.startDateTime)}</p>}
          </Link>
        )}

        <div className="flex items-center gap-1.5">
          {(["GOING", "INTERESTED", "DECIDING"] as RsvpStatus[]).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setRsvp(st)}
              className={
                "min-h-8 flex-1 rounded-lg px-2 text-xs font-semibold transition-colors " +
                (squad.myRsvp === st ? "bg-action text-action-fg" : "bg-[var(--surface)] text-muted hover:text-paper")
              }
            >
              {rsvpLabel(st)}
            </button>
          ))}
        </div>
      </header>

      <div role="tablist" className="grid grid-cols-3 rounded-xl bg-[var(--surface)] p-1">
        <button type="button" role="tab" aria-selected={tab === "chat"} onClick={() => setTab("chat")} className={"inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg text-xs font-semibold " + (tab === "chat" ? "bg-gold text-ink" : "text-muted")}>
          <MessageCircle className="size-3.5" />
          <span>Chat</span>
        </button>
        <button type="button" role="tab" aria-selected={tab === "poll"} onClick={() => setTab("poll")} className={"inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg text-xs font-semibold " + (tab === "poll" ? "bg-gold text-ink" : "text-muted")}>
          <BarChart3 className="size-3.5" />
          <span>Polls ({squad.polls.length})</span>
        </button>
        <button type="button" role="tab" aria-selected={tab === "crew"} onClick={() => setTab("crew")} className={"inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg text-xs font-semibold " + (tab === "crew" ? "bg-gold text-ink" : "text-muted")}>
          <Users className="size-3.5" />
          <span>Crew ({squad.members.length})</span>
        </button>
      </div>

      {tab === "chat" && (
        <div className="space-y-3">
          {squad.messages.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted">Drop a message or forward an event into the squad chat.</p>
          ) : (
            <div className="space-y-3">
              {squad.messages.map((m) => (
                <div key={m.id} className={"flex flex-col " + (m.isMine ? "items-end" : "items-start")}>
                  {!m.isMine && <span className="mb-0.5 px-1 text-[11px] font-semibold text-gold">@{m.senderHandle}</span>}
                  <div className={"max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm " + (m.isMine ? "bg-gold text-ink" : "border border-line bg-[var(--card-bg)] text-paper")}>
                    {m.body ? <p className="whitespace-pre-wrap"><ChatText text={m.body} mentions={!m.isMine} /></p> : null}
                    {m.sharedEvent && <SharedEventPreview card={m.sharedEvent} />}
                  </div>
                  <span className="mt-1 inline-flex items-center gap-1 px-1 text-[10px] text-muted">
                    <span>{when(m.createdAt)}</span>
                    <OutgoingTicks message={m} />
                  </span>
                </div>
              ))}
            </div>
          )}
          <form onSubmit={sendChat} className="flex gap-2 border-t border-line pt-3">
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              maxLength={1000}
              placeholder="Message the squad…"
              className="min-h-11 flex-1 rounded-full border border-line bg-input px-4 text-sm text-paper placeholder:text-muted focus:border-gold focus:outline-none"
            />
            <button type="submit" disabled={!draft.trim()} className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-action px-4 text-sm font-semibold text-action-fg disabled:opacity-50">
              <Send className="size-4" />
              <span>Send</span>
            </button>
          </form>
        </div>
      )}

      {tab === "poll" && (
        <div className="space-y-4">
          {squad.polls.map((poll) => (
            <div key={poll.id} className="card space-y-3 p-4">
              <p className="text-sm font-semibold text-paper">{poll.question}</p>
              <div className="space-y-2">
                {poll.options.map((opt) => {
                  const pct = poll.totalVotes > 0 ? Math.round((opt.votes / poll.totalVotes) * 100) : 0;
                  const mine = poll.myOptionId === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => castVote(poll.id, opt.id)}
                      className={"relative w-full overflow-hidden rounded-xl border p-3 text-left transition-colors " + (mine ? "border-gold bg-gold/10" : "border-line bg-[var(--surface)] hover:border-gold/60")}
                    >
                      <span className="absolute inset-y-0 left-0 bg-gold/20" style={{ width: pct + "%" }} aria-hidden="true" />
                      <span className="relative flex items-center justify-between gap-2 text-xs font-semibold text-paper">
                        <span>{opt.label}</span>
                        <span className="text-gold">{opt.votes} ({pct}%)</span>
                      </span>
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-muted">{poll.totalVotes} {poll.totalVotes === 1 ? "vote" : "votes"}</p>
            </div>
          ))}

          <form onSubmit={submitPoll} className="card space-y-3 p-4">
            <h2 className="flex items-center gap-1.5 text-sm font-semibold text-paper">
              <Plus className="size-4 text-gold" />
              <span>Start a quick poll</span>
            </h2>
            <input type="text" value={pollQuestion} onChange={(e) => setPollQuestion(e.target.value)} required maxLength={160} placeholder="Which gig are we hitting Saturday?" className="min-h-10 w-full rounded-xl border border-line bg-input px-3 text-sm text-paper focus:border-gold focus:outline-none" />
            <input type="text" value={opt1} onChange={(e) => setOpt1(e.target.value)} required maxLength={120} placeholder="Option 1 (e.g. Pretoria Amapiano Rooftop)" className="min-h-10 w-full rounded-xl border border-line bg-input px-3 text-sm text-paper focus:border-gold focus:outline-none" />
            <input type="text" value={opt2} onChange={(e) => setOpt2(e.target.value)} required maxLength={120} placeholder="Option 2 (e.g. Braamfontein Sundowners)" className="min-h-10 w-full rounded-xl border border-line bg-input px-3 text-sm text-paper focus:border-gold focus:outline-none" />
            <input type="text" value={opt3} onChange={(e) => setOpt3(e.target.value)} maxLength={120} placeholder="Option 3 (optional)" className="min-h-10 w-full rounded-xl border border-line bg-input px-3 text-sm text-paper focus:border-gold focus:outline-none" />
            <button type="submit" className="inline-flex min-h-10 w-full items-center justify-center rounded-xl bg-action px-4 text-sm font-semibold text-action-fg">
              Create poll
            </button>
          </form>
        </div>
      )}

      {tab === "crew" && (
        <div className="space-y-4">
          <div className="card space-y-3 p-4">
            <p className="text-sm font-semibold text-paper">Share squad join link</p>
            <p className="text-xs text-muted">
              Friends who join Azantix via your squad link count towards your <Link href="/invite" className="text-gold underline">invite referral credit</Link>.
            </p>
            <p className="break-all rounded-lg bg-[var(--surface)] px-3 py-2 font-mono text-[11px] text-paper">{joinUrl}</p>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={copyInvite} className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl bg-[var(--surface)] px-3 text-xs font-semibold text-paper">
                {copied ? <Check className="size-4 text-success" /> : <Copy className="size-4" />}
                <span>{copied ? "Copied" : "Copy link"}</span>
              </button>
              <a href={whatsAppHref(waText)} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center justify-center rounded-xl bg-[#25d366] px-3 text-xs font-semibold text-[#0c0b09]">
                Share WhatsApp join link
              </a>
            </div>
          </div>

          <form onSubmit={inviteFriend} className="flex gap-2">
            <input
              type="text"
              value={inviteHandle}
              onChange={(e) => setInviteHandle(e.target.value)}
              placeholder="Add friend by @handle"
              className="min-h-10 flex-1 rounded-xl border border-line bg-input px-3 text-sm text-paper focus:border-gold focus:outline-none"
            />
            <button type="submit" className="inline-flex min-h-10 items-center gap-1 rounded-xl bg-action px-4 text-xs font-semibold text-action-fg">
              <UserPlus className="size-3.5" />
              <span>Add</span>
            </button>
          </form>

          <ul className="divide-y divide-line rounded-2xl border border-line bg-[var(--card-bg)] px-4">
            <InfiniteList as="li">
              {squad.members.map((m) => (
              <li key={m.userId} className="flex items-center justify-between gap-3 py-3">
                <Link href={"/u/" + encodeURIComponent(m.handle)} className="flex min-w-0 items-center gap-2.5">
                  <SocialAvatar name={m.displayName} src={m.avatarUrl} size="sm" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-paper">{m.displayName}</p>
                    <p className="truncate text-xs text-muted">@{m.handle}{m.role === "OWNER" ? " · Host" : ""}</p>
                  </div>
                </Link>
                <span className={
                  "shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold " +
                  (m.rsvpStatus === "GOING" ? "bg-action/15 text-action-text" : "bg-[var(--surface)] text-muted")
                }>
                  {rsvpLabel(m.rsvpStatus)}
                </span>
              </li>
            ))}
            </InfiniteList>
          </ul>
        </div>
      )}
    </div>
  );
}
