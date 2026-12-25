"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Check, Lock, Search, Send, Sparkles, Star, Users, X } from "lucide-react";
import { toast } from "sonner";
import { getToken, safeNext, when } from "@/lib/api";
import { searchPeople, type SocialProfile } from "@/lib/social";
import {
  addCloseFriend,
  createSquad,
  fetchCloseFriends,
  fetchSquads,
  postSquadMessage,
  removeCloseFriend,
  sendDmMessage,
  startDmThread,
  tokenizeMentions,
  updateAttendanceVisibility,
  visibilityLabel,
  type AttendanceVisibility,
  type CloseFriendsState,
  type SharedEventCard,
  type SquadSummary,
} from "@/lib/social-phases";
import { SocialAvatar } from "@/components/social-ui";
import { linkTarget, splitLinks } from "@/lib/post-share";

/** Renders text with clickable gold @handle links to /u/[handle]. */
export function MentionText({ text, className }: { text: string; className?: string }) {
  const tokens = tokenizeMentions(text);
  return (
    <span className={className}>
      {tokens.map((tok, i) =>
        tok.type === "mention" ? (
          <Link key={i} href={"/u/" + encodeURIComponent(tok.handle)} className="font-semibold text-gold hover:underline">
            {tok.value}
          </Link>
        ) : (
          <span key={i}>{tok.value}</span>
        ),
      )}
    </span>
  );
}

/**
 * Chat text with @mentions and tappable links, so a forwarded post link (/posts?post=<id>)
 * opens the post straight from the DM or squad chat.
 */
export function ChatText({ text, mentions = true }: { text: string; mentions?: boolean }) {
  const parts = splitLinks(text);
  return (
    <>
      {parts.map((part, i) => {
        if (!part.href) return mentions ? <MentionText key={i} text={part.text} /> : <span key={i}>{part.text}</span>;
        const origin = typeof window !== "undefined" ? window.location.origin : "https://www.azantix.co.za";
        const target = linkTarget(part.href, origin);
        const cls = "break-all font-semibold underline underline-offset-2";
        return target.internal ? (
          <Link key={i} href={target.href} className={cls}>
            {part.text}
          </Link>
        ) : (
          <a key={i} href={target.href} target="_blank" rel="noopener noreferrer" className={cls}>
            {part.text}
          </a>
        );
      })}
    </>
  );
}

/** Rich clickable event/story card inside DM or squad chats. */
export function SharedEventPreview({ card }: { card: SharedEventCard }) {
  return (
    <Link
      href={"/events/" + encodeURIComponent(card.slug)}
      className="mt-1.5 block rounded-xl border border-gold/30 bg-[var(--bg)]/80 p-3 text-left transition-colors hover:border-gold"
    >
      <p className="text-[10px] font-semibold uppercase tracking-wider text-gold">
        {card.kind === "story" ? "Shared story" : "Shared event"}
      </p>
      <p className="mt-0.5 line-clamp-1 text-sm font-semibold text-paper">{card.title}</p>
      {(card.venueName || card.startDateTime) && (
        <p className="mt-0.5 truncate text-xs text-muted">
          {[card.venueName, card.startDateTime ? when(card.startDateTime) : ""].filter(Boolean).join(" · ")}
        </p>
      )}
    </Link>
  );
}

/** In-app "Send to…" modal to forward an event or story straight into a DM or Squad chat. */
export function SendToModal({
  open,
  onClose,
  eventId,
  eventTitle,
  kind = "event",
  shareText,
}: {
  open: boolean;
  onClose: () => void;
  eventId: string;
  eventTitle: string;
  kind?: "event" | "story" | "post";
  /**
   * Social posts have no shared-card field on the server, so a post is forwarded as text:
   * a short author/caption preview plus its /posts?post=<id> link, which the recipient can tap.
   */
  shareText?: string;
}) {
  const [query, setQuery] = useState("");
  const [note, setNote] = useState("");
  const [people, setPeople] = useState<SocialProfile[]>([]);
  const [squads, setSquads] = useState<SquadSummary[]>([]);
  const [sentIds, setSentIds] = useState<Record<string, boolean>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !getToken()) return;
    let live = true;
    fetchSquads().then((r) => { if (live) setSquads(r.squads || []); }).catch(() => {});
    searchPeople(query, 20).then((r) => { if (live) setPeople((r.people || []).filter((p) => !p.isSelf)); }).catch(() => {});
    return () => { live = false; };
  }, [open, query]);

  if (!open) return null;

  async function sendToPerson(person: SocialProfile) {
    setBusyId("u:" + person.userId);
    try {
      const thread = await startDmThread(person.handle);
      if (kind === "post") {
        await sendDmMessage(thread.id, { body: [note.trim(), shareText || ""].filter(Boolean).join("\n") });
      } else {
        await sendDmMessage(thread.id, {
          body: note.trim(),
          sharedEventId: kind === "event" ? eventId : undefined,
          sharedStoryEventId: kind === "story" ? eventId : undefined,
        });
      }
      setSentIds((prev) => ({ ...prev, ["u:" + person.userId]: true }));
      toast.success("Sent to @" + person.handle);
    } catch (e) {
      toast.error((e as Error).message || "Could not send right now.");
    } finally {
      setBusyId(null);
    }
  }

  async function sendToSquad(squad: SquadSummary) {
    setBusyId("s:" + squad.id);
    try {
      await postSquadMessage(squad.id, {
        body:
          kind === "post"
            ? [note.trim(), shareText || ""].filter(Boolean).join("\n")
            : note.trim() || (kind === "story" ? "Check out this story" : "Check out this event"),
        sharedEventId: kind === "post" ? undefined : eventId,
      });
      setSentIds((prev) => ({ ...prev, ["s:" + squad.id]: true }));
      toast.success("Sent to " + squad.name);
    } catch (e) {
      toast.error((e as Error).message || "Could not send to squad.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="send-to-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-4 sm:items-center"
      onClick={onClose}
    >
      <div
        className="max-h-[85vh] w-full max-w-md overflow-y-auto rounded-2xl border border-line bg-[var(--card-bg)] p-5 text-paper shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="min-w-0">
            <h2 id="send-to-title" className="text-base font-semibold">Send to…</h2>
            <p className="truncate text-xs text-muted">{eventTitle}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="inline-flex size-9 items-center justify-center rounded-full bg-[var(--surface)] text-paper">
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        <input
          type="text"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={240}
          placeholder="Add a note (optional)…"
          className="mt-3 min-h-10 w-full rounded-xl border border-line bg-input px-3 text-sm text-paper placeholder:text-muted focus:border-gold focus:outline-none"
        />

        <label className="focus-shell mt-2 flex min-h-10 items-center gap-2 rounded-xl bg-input px-3 text-muted focus-within:ring-2 focus-within:ring-gold">
          <Search className="size-4 shrink-0" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search friends or @handle"
            className="min-h-10 w-full bg-transparent text-sm text-paper placeholder:text-muted focus:outline-none"
          />
        </label>

        {squads.length > 0 && (
          <div className="mt-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">Your squads</p>
            <ul className="mt-2 divide-y divide-line">
              {squads.map((sq) => {
                const key = "s:" + sq.id;
                const sent = !!sentIds[key];
                return (
                  <li key={sq.id} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-gold/15 text-gold">
                        <Users className="size-4" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-paper">{sq.name}</p>
                        <p className="text-xs text-muted">{sq.memberCount} in squad</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={sent || busyId === key}
                      onClick={() => sendToSquad(sq)}
                      className={"inline-flex min-h-8 items-center gap-1 rounded-lg px-3 text-xs font-semibold " + (sent ? "bg-[var(--surface)] text-success" : "bg-action text-action-fg")}
                    >
                      {sent ? <Check className="size-3.5" /> : <Send className="size-3.5" />}
                      <span>{sent ? "Sent" : "Send"}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        <div className="mt-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">People</p>
          {people.length === 0 ? (
            <p className="py-4 text-center text-xs text-muted">No profiles found yet.</p>
          ) : (
            <ul className="mt-2 divide-y divide-line">
              {people.map((p) => {
                const key = "u:" + p.userId;
                const sent = !!sentIds[key];
                return (
                  <li key={p.userId} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <SocialAvatar name={p.displayName} src={p.avatarUrl} size="sm" />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-paper">
                          {p.displayName}
                          {p.isFriend && <span className="ml-1.5 rounded-full bg-gold/15 px-1.5 py-0.5 text-[10px] text-gold">Friend</span>}
                        </p>
                        <p className="truncate text-xs text-muted">@{p.handle}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={sent || busyId === key}
                      onClick={() => sendToPerson(p)}
                      className={"inline-flex min-h-8 items-center gap-1 rounded-lg px-3 text-xs font-semibold " + (sent ? "bg-[var(--surface)] text-success" : "bg-action text-action-fg")}
                    >
                      {sent ? <Check className="size-3.5" /> : <Send className="size-3.5" />}
                      <span>{sent ? "Sent" : "Send"}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

/** Paper-plane Send button for event cards, event detail, and story viewer. */
export function SendEventButton({
  eventId,
  eventTitle,
  kind = "event",
  returnPath = "/",
  compact = false,
  feedIcon = false,
}: {
  eventId: string;
  eventTitle: string;
  kind?: "event" | "story";
  returnPath?: string;
  compact?: boolean;
  /** Home feed icon row: same 24px icon and hover as the neighbouring Like / Comment / Share icons. */
  feedIcon?: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);

  function trigger() {
    if (!getToken()) {
      router.push("/login?next=" + encodeURIComponent(safeNext(returnPath)));
      return;
    }
    setOpen(true);
  }

  return (
    <>
      {compact ? (
        <button
          type="button"
          onClick={trigger}
          aria-label={"Send " + eventTitle + " to a friend or squad"}
          title="Send to"
          className={
            feedIcon
              ? "inline-flex size-11 items-center justify-center rounded-full text-paper hover:bg-raised focus-visible:outline focus-visible:outline-2"
              : "inline-flex size-11 items-center justify-center rounded-full text-paper hover:text-gold"
          }
        >
          <Send className={feedIcon ? "size-6" : "size-5"} aria-hidden="true" />
        </button>
      ) : (
        <button
          type="button"
          onClick={trigger}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[var(--surface)] px-3 text-xs font-semibold text-paper hover:opacity-90"
        >
          <Send className="size-3.5 text-gold" aria-hidden="true" />
          <span>Send</span>
        </button>
      )}
      <SendToModal open={open} onClose={() => setOpen(false)} eventId={eventId} eventTitle={eventTitle} kind={kind} />
    </>
  );
}

/** "Plan with friends" button on event detail that spins up a Private Squad linked to this event. */
export function PlanWithFriendsButton({ eventId, eventTitle, eventSlug }: { eventId: string; eventTitle: string; eventSlug: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(eventTitle.slice(0, 50) + " Squad");
  const [busy, setBusy] = useState(false);

  function trigger() {
    if (!getToken()) {
      router.push("/login?next=" + encodeURIComponent("/events/" + eventSlug));
      return;
    }
    setOpen(true);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const sq = await createSquad({ name: name.trim(), description: "Planning " + eventTitle, eventId });
      setOpen(false);
      router.push("/squads/" + sq.id);
    } catch (err) {
      toast.error((err as Error).message || "Could not create squad.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={trigger}
        className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-action px-3 text-xs font-semibold text-action-fg hover:bg-action-hover"
      >
        <Users className="size-3.5" aria-hidden="true" />
        <span>Plan with friends</span>
      </button>
      {open && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-4 sm:items-center" onClick={() => setOpen(false)}>
          <form onSubmit={submit} className="w-full max-w-sm rounded-2xl border border-line bg-[var(--card-bg)] p-5 text-paper shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold">Plan with friends</h2>
              <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="inline-flex size-8 items-center justify-center rounded-full bg-[var(--surface)]"><X className="size-4" /></button>
            </div>
            <p className="mt-1 text-xs text-muted">Start a private squad for {eventTitle} with chat, polls, RSVP tracking and a WhatsApp join link.</p>
            <label className="mt-4 block">
              <span className="text-xs font-semibold text-muted">Squad name</span>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={80}
                required
                className="mt-1 min-h-11 w-full rounded-xl border border-line bg-input px-3 text-sm text-paper focus:border-gold focus:outline-none"
              />
            </label>
            <button type="submit" disabled={busy} className="mt-4 inline-flex min-h-10 w-full items-center justify-center rounded-xl bg-action px-4 text-sm font-semibold text-action-fg hover:bg-action-hover disabled:opacity-60">
              {busy ? "Creating squad…" : "Create squad"}
            </button>
          </form>
        </div>
      )}
    </>
  );
}

/** Close Friends & Attendance Visibility manager modal on Profile (/tickets). */
export function CloseFriendsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [state, setState] = useState<CloseFriendsState | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let live = true;
    fetchCloseFriends().then((s) => { if (live) setState(s); }).catch(() => { if (live) setState({ attendanceVisibility: "FRIENDS", closeFriends: [], mutualFriends: [] }); });
    return () => { live = false; };
  }, [open]);

  if (!open) return null;

  async function toggleFriend(userId: string, currentlyClose: boolean) {
    setBusyId(userId);
    try {
      const next = currentlyClose ? await removeCloseFriend(userId) : await addCloseFriend(userId);
      setState(next);
    } catch (e) {
      toast.error((e as Error).message || "Could not update Close Friends.");
    } finally {
      setBusyId(null);
    }
  }

  async function changeVisibility(v: AttendanceVisibility) {
    try {
      await updateAttendanceVisibility(v);
      setState((prev) => (prev ? { ...prev, attendanceVisibility: v } : prev));
      toast.success("Attendance visibility set to " + visibilityLabel(v));
    } catch (e) {
      toast.error((e as Error).message || "Could not update privacy.");
    }
  }

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="close-friends-title" className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-4 sm:items-center" onClick={onClose}>
      <div className="max-h-[85vh] w-full max-w-md overflow-y-auto rounded-2xl border border-line bg-[var(--card-bg)] p-5 text-paper shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Star className="size-4 fill-gold text-gold" aria-hidden="true" />
            <h2 id="close-friends-title" className="text-base font-semibold">Close Friends &amp; Privacy</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="inline-flex size-9 items-center justify-center rounded-full bg-[var(--surface)]"><X className="size-4" /></button>
        </div>

        <div className="mt-4 rounded-xl border border-line bg-[var(--surface)] p-3">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-paper">
            <Lock className="size-3.5 text-gold" aria-hidden="true" />
            Who can see which events you&apos;re attending?
          </p>
          <div className="mt-2 grid grid-cols-3 gap-1.5">
            {(["PUBLIC", "FRIENDS", "CLOSE_FRIENDS"] as AttendanceVisibility[]).map((opt) => {
              const active = state?.attendanceVisibility === opt;
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => changeVisibility(opt)}
                  className={"min-h-9 rounded-lg px-2 text-xs font-semibold transition-colors " + (active ? "bg-gold text-ink" : "bg-[var(--card-bg)] text-muted hover:text-paper")}
                >
                  {visibilityLabel(opt)}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">
            Mutual friends ({state?.closeFriends.length ?? 0} in Close Friends)
          </p>
          {state === null ? (
            <p className="py-6 text-center text-sm text-muted">Loading…</p>
          ) : state.mutualFriends.length === 0 ? (
            <div className="py-6 text-center">
              <Sparkles className="mx-auto size-6 text-gold" aria-hidden="true" />
              <p className="mt-2 text-sm text-muted">Mutual followers appear here so you can star your inner circle.</p>
            </div>
          ) : (
            <ul className="mt-2 divide-y divide-line">
              {state.mutualFriends.map((f) => (
                <li key={f.userId} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <SocialAvatar name={f.displayName} src={f.avatarUrl} size="sm" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-paper">{f.displayName}</p>
                      <p className="truncate text-xs text-muted">@{f.handle}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busyId === f.userId}
                    onClick={() => toggleFriend(f.userId, f.isCloseFriend)}
                    className={
                      "inline-flex min-h-8 items-center gap-1 rounded-lg px-3 text-xs font-semibold " +
                      (f.isCloseFriend ? "bg-action text-action-fg" : "border border-line bg-[var(--surface)] text-paper")
                    }
                  >
                    <Star className={"size-3.5 " + (f.isCloseFriend ? "fill-ink" : "")} aria-hidden="true" />
                    <span>{f.isCloseFriend ? "Close Friend" : "Add"}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
