"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Eye, Pause, Play, Plus, Repeat, Send, Trash2, X } from "lucide-react";
import { getToken, getUser, SESSION_EVENT } from "@/lib/api";
import { fetchMyProfile } from "@/lib/social";
import { initialsFor, signInHref } from "@/lib/post-composer";
import {
  STORY_REACTIONS,
  STORY_REPLY_MAX,
  STORIES_CHANGED_EVENT,
  canUseRecurringStories,
  deleteStory,
  fetchMyStories,
  fetchStories,
  fetchStoryReplies,
  groupStoriesByAuthor,
  reactToStory,
  recordStoryView,
  recurrenceLabel,
  replyToStory,
  storyAge,
  storyBackground,
  updateStoryRecurrence,
  type StoryEmoji,
  type StoryGroup,
  type StoryReplyItem,
  type UserStory,
} from "@/lib/stories";
import { CreateStoryModal } from "@/components/create-story-modal";

type Me = { signedIn: boolean; avatar: string | null; name: string; role: string };

function useMe(): Me {
  const [me, setMe] = useState<Me>({ signedIn: false, avatar: null, name: "", role: "" });
  useEffect(() => {
    let live = true;
    const sync = () => {
      const authed = !!getToken();
      const u = authed ? getUser() : null;
      setMe({ signedIn: authed, avatar: null, name: u?.firstName || "", role: u?.role || "" });
      if (!authed) return;
      fetchMyProfile()
        .then((p) => {
          if (live) setMe((m) => ({ ...m, avatar: p.avatarUrl || null, name: p.displayName || p.handle || m.name }));
        })
        .catch(() => {});
    };
    sync();
    window.addEventListener(SESSION_EVENT, sync);
    return () => {
      live = false;
      window.removeEventListener(SESSION_EVENT, sync);
    };
  }, []);
  return me;
}

function Avatar({ src, name, className }: { src?: string | null; name: string; className: string }) {
  return (
    <span className={"flex items-center justify-center overflow-hidden rounded-full bg-gold/15 font-bold text-[var(--gold-text)] " + className}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" className="size-full object-cover" />
      ) : (
        initialsFor(name || "Azantix")
      )}
    </span>
  );
}

/**
 * "Your story +" tile and server-backed user Stories for the Home stories strip.
 * Rendered as <li> items inside the strip's list, before the existing event poster stories.
 */
export function UserStoriesStripItems() {
  const router = useRouter();
  const me = useMe();
  const [stories, setStories] = useState<UserStory[]>([]);
  const [canRecur, setCanRecur] = useState(false);
  const [tierKnown, setTierKnown] = useState(false);
  const [composer, setComposer] = useState(false);
  const [openGroup, setOpenGroup] = useState<number | null>(null);

  const load = useCallback(() => {
    fetchStories()
      .then(setStories)
      .catch(() => setStories([]));
  }, []);

  useEffect(() => {
    load();
    window.addEventListener(STORIES_CHANGED_EVENT, load);
    return () => window.removeEventListener(STORIES_CHANGED_EVENT, load);
  }, [load]);

  useEffect(() => {
    if (!me.signedIn) {
      setCanRecur(false);
      setTierKnown(true);
      return;
    }
    let live = true;
    fetchMyStories()
      .then((r) => {
        if (!live) return;
        setCanRecur(canUseRecurringStories(r.tier, me.role, r.canUseRecurringStories));
        setTierKnown(true);
      })
      .catch(() => {
        if (live) setTierKnown(true);
      });
    return () => {
      live = false;
    };
  }, [me.signedIn, me.role]);

  const groups = useMemo(() => groupStoriesByAuthor(stories), [stories]);
  const myGroupIndex = groups.findIndex((g) => g.isOwner);

  function openComposer() {
    if (!me.signedIn) {
      router.push(signInHref("/"));
      return;
    }
    setComposer(true);
  }

  return (
    <>
      <li className="w-[4.5rem] shrink-0" data-testid="your-story-tile">
        <div className="flex w-full flex-col items-center gap-1">
          <span className="relative block">
            <button
              type="button"
              onClick={() => (myGroupIndex >= 0 ? setOpenGroup(myGroupIndex) : openComposer())}
              aria-label={myGroupIndex >= 0 ? "View your story" : "Add to your story"}
              className={"block rounded-full p-0.5 " + (myGroupIndex >= 0 ? "bg-gold" : "border-2 border-dashed border-gold/70")}
            >
              <Avatar src={me.avatar} name={me.signedIn ? me.name : "You"} className="size-14 border-2 border-[var(--bg)] text-sm" />
            </button>
            <button
              type="button"
              onClick={openComposer}
              aria-label="Add to your story"
              className="absolute -bottom-0.5 -right-0.5 inline-flex size-6 items-center justify-center rounded-full border-2 border-[var(--bg)] bg-[var(--action)] text-[var(--action-fg)] hover:bg-[var(--action-hover)]"
            >
              <Plus className="size-3.5" strokeWidth={3} aria-hidden="true" />
            </button>
          </span>
          <span className="w-full truncate text-center text-xs leading-tight text-paper">Your story</span>
        </div>
      </li>

      {groups.map((g, i) =>
        g.isOwner ? null : (
          <li key={g.userId} className="w-[4.5rem] shrink-0" data-testid="user-story-tile">
            <button
              type="button"
              onClick={() => setOpenGroup(i)}
              aria-label={"View story, " + g.displayName + (g.isRecurring ? " (recurring)" : "")}
              className="flex w-full flex-col items-center gap-1"
            >
              <span className="relative block rounded-full bg-gold p-0.5">
                {g.stories[0]?.imageUrl ? (
                  <span className="block size-14 overflow-hidden rounded-full border-2 border-[var(--bg)] bg-raised">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={g.stories[0].imageUrl} alt="" className="size-full object-cover" />
                  </span>
                ) : (
                  <Avatar src={g.avatarUrl} name={g.displayName} className="size-14 border-2 border-[var(--bg)] text-sm" />
                )}
                {g.isRecurring && (
                  <span
                    className="absolute -bottom-0.5 -right-0.5 inline-flex size-5 items-center justify-center rounded-full border-2 border-[var(--bg)] bg-[#C5A880] text-[#121212]"
                    title="Recurring Story"
                    aria-hidden="true"
                  >
                    <Repeat className="size-3" strokeWidth={3} />
                  </span>
                )}
              </span>
              <span className="w-full truncate text-center text-xs leading-tight text-paper">{g.displayName}</span>
            </button>
          </li>
        ),
      )}

      {openGroup !== null && groups[openGroup] && (
        <UserStoryViewer groups={groups} groupIndex={openGroup} onGroup={setOpenGroup} onClose={() => setOpenGroup(null)} onChanged={load} />
      )}
      <CreateStoryModal open={composer} onClose={() => setComposer(false)} canRecur={canRecur} tierKnown={tierKnown} onCreated={load} />
    </>
  );
}

function UserStoryViewer({
  groups,
  groupIndex,
  onGroup,
  onClose,
  onChanged,
}: {
  groups: StoryGroup[];
  groupIndex: number;
  onGroup: (i: number) => void;
  onClose: () => void;
  onChanged: () => void;
}) {
  const group = groups[groupIndex];
  const [idx, setIdx] = useState(0);
  const story: UserStory | undefined = group?.stories[Math.min(idx, (group?.stories.length || 1) - 1)];
  const signedIn = typeof window !== "undefined" && !!getToken();
  const [mine, setMine] = useState<StoryEmoji | null>(null);
  const [count, setCount] = useState(0);
  const [views, setViews] = useState(0);
  const [replies, setReplies] = useState<StoryReplyItem[]>([]);
  const [draft, setDraft] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [ownerStory, setOwnerStory] = useState<UserStory | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => setIdx(0), [groupIndex]);

  useEffect(() => {
    if (!story) return;
    setMine(story.myReaction ?? null);
    setCount(story.reactionCount || 0);
    setViews(story.viewCount || 0);
    setReplies([]);
    setDraft("");
    setStatus("");
    setOwnerStory(null);
    closeRef.current?.focus();
    if (!signedIn) return;
    recordStoryView(story.id)
      .then((r) => setViews(r.viewCount))
      .catch(() => {});
    fetchStoryReplies(story.id)
      .then(setReplies)
      .catch(() => {});
    if (story.isOwner && story.isRecurring) {
      fetchMyStories()
        .then((r) => setOwnerStory(r.stories.find((s) => s.id === story.id) || null))
        .catch(() => {});
    }
  }, [story, signedIn]);

  const next = useCallback(() => {
    if (!group) return;
    if (idx < group.stories.length - 1) setIdx(idx + 1);
    else if (groupIndex < groups.length - 1) onGroup(groupIndex + 1);
    else onClose();
  }, [group, idx, groupIndex, groups.length, onGroup, onClose]);

  const prev = useCallback(() => {
    if (idx > 0) setIdx(idx - 1);
    else if (groupIndex > 0) onGroup(groupIndex - 1);
  }, [idx, groupIndex, onGroup]);

  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      const typing = ev.target instanceof HTMLElement && (ev.target.tagName === "INPUT" || ev.target.tagName === "TEXTAREA");
      if (ev.key === "Escape") onClose();
      if (typing) return;
      if (ev.key === "ArrowRight") next();
      if (ev.key === "ArrowLeft") prev();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [next, prev, onClose]);

  if (!group || !story) return null;
  const bg = storyBackground(story.backgroundStyle);
  const recurringNow = ownerStory ?? story;

  async function react(emoji: StoryEmoji) {
    if (!story) return;
    try {
      const r = await reactToStory(story.id, emoji);
      setMine(r.myReaction);
      setCount(r.reactionCount);
    } catch (e) {
      setStatus(e instanceof Error ? e.message : "Could not react right now.");
    }
  }

  async function sendReply() {
    const body = draft.trim().slice(0, STORY_REPLY_MAX);
    if (!body || !story) return;
    try {
      const r = await replyToStory(story.id, body);
      setReplies((prev) => [...prev, r]);
      setDraft("");
      setStatus("Reply sent");
    } catch (e) {
      setStatus(e instanceof Error ? e.message : "Could not send your reply.");
    }
  }

  async function togglePause() {
    if (!story) return;
    setBusy(true);
    try {
      const updated = await updateStoryRecurrence(story.id, { recurrenceActive: !recurringNow.recurrenceActive });
      setOwnerStory(updated);
      setStatus(updated.recurrenceActive ? "Repeat resumed" : "Repeat paused");
      onChanged();
    } catch (e) {
      setStatus(e instanceof Error ? e.message : "Could not update the repeat.");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!story) return;
    setBusy(true);
    try {
      await deleteStory(story.id);
      onChanged();
      onClose();
    } catch (e) {
      setStatus(e instanceof Error ? e.message : "Could not delete this story.");
      setBusy(false);
    }
  }

  return (
    <div role="dialog" aria-modal="true" aria-label={"Story by " + group.displayName} className="ig-story fixed inset-x-0 top-0 z-[60] flex h-dvh flex-col bg-[#121212] text-[#F5F2EB]" data-testid="user-story-viewer">
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col">
        <div className="flex gap-1 px-3 pt-3" aria-hidden="true">
          {group.stories.map((s, i) => (
            <span key={s.id} className={"h-0.5 flex-1 rounded-full " + (i <= idx ? "bg-[#C5A880]" : "bg-white/25")} />
          ))}
        </div>
        <div className="flex items-center gap-2 px-3 py-2">
          <Avatar src={group.avatarUrl} name={group.displayName} className="size-9 border border-[#C5A880] text-xs" />
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-1.5 truncate text-sm font-semibold">
              {group.isOwner ? "Your story" : group.displayName}
              {group.tierEmblem === "CROWN_GOLD" && <span className="rounded-full border border-[#C5A880] px-1.5 text-[10px] font-bold text-[#C5A880]">Premier</span>}
              <span className="text-xs font-normal text-[#A3A098]">{storyAge(story.createdAt)}</span>
            </p>
            {story.isRecurring && (
              <p className="flex items-center gap-1 text-xs text-[#C5A880]">
                <Repeat className="size-3" aria-hidden="true" /> {recurrenceLabel(story.recurrenceRule, story.recurrenceDays)}
              </p>
            )}
          </div>
          <button ref={closeRef} type="button" onClick={onClose} aria-label="Close story" className="inline-flex size-11 items-center justify-center rounded-full text-[#F5F2EB] hover:bg-white/10">
            <X className="size-6" aria-hidden="true" />
          </button>
        </div>

        <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden">
          {story.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={story.imageUrl} alt={story.caption || "Story"} className="max-h-full w-full object-contain" />
          ) : (
            <div className="flex size-full items-center justify-center px-8" style={{ background: bg.css }}>
              <p className="text-center text-2xl font-bold leading-snug" style={{ color: bg.fg }}>
                {story.caption}
              </p>
            </div>
          )}
          {story.imageUrl && story.caption && (
            <p className="absolute inset-x-6 bottom-6 rounded-xl bg-black/60 px-3 py-2 text-center text-base font-semibold text-[#F5F2EB]">{story.caption}</p>
          )}
          {story.linkedEvent && (
            <Link href={"/events/" + encodeURIComponent(story.linkedEvent.slug)} className="absolute inset-x-10 top-4 inline-flex min-h-10 items-center justify-center rounded-full bg-[#059669] px-4 text-sm font-bold text-[#121212]">
              {story.linkedEvent.title}
            </Link>
          )}
          <button type="button" onClick={prev} aria-label="Previous story" className="absolute left-1 top-1/2 inline-flex size-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/40 text-white">
            <ChevronLeft className="size-6" aria-hidden="true" />
          </button>
          <button type="button" onClick={next} aria-label="Next story" className="absolute right-1 top-1/2 inline-flex size-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/40 text-white">
            <ChevronRight className="size-6" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-2 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2">
          {story.isOwner ? (
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-white/10 px-3">
                <Eye className="size-4" aria-hidden="true" /> {views} {views === 1 ? "view" : "views"}
              </span>
              <span className="inline-flex min-h-10 items-center rounded-full bg-white/10 px-3">
                {count} {count === 1 ? "reaction" : "reactions"} · {story.replyCount} {story.replyCount === 1 ? "reply" : "replies"}
              </span>
              {story.isRecurring && (
                <button type="button" disabled={busy} onClick={togglePause} className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-[#C5A880] px-3 font-semibold text-[#C5A880] disabled:opacity-50">
                  {recurringNow.recurrenceActive ? <Pause className="size-4" aria-hidden="true" /> : <Play className="size-4" aria-hidden="true" />}
                  {recurringNow.recurrenceActive ? "Pause repeat" : "Resume repeat"}
                </button>
              )}
              <button type="button" disabled={busy} onClick={remove} className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-rose-400/60 px-3 font-semibold text-rose-300 disabled:opacity-50">
                <Trash2 className="size-4" aria-hidden="true" /> Delete
              </button>
            </div>
          ) : !signedIn ? (
            <Link href={"/login?next=" + encodeURIComponent("/")} className="inline-flex min-h-11 items-center rounded-full bg-white/10 px-4 text-sm font-semibold">
              Sign in to react or reply
            </Link>
          ) : (
            <>
              <div className="flex items-center gap-2" role="group" aria-label={"React to " + group.displayName + "'s story"}>
                {STORY_REACTIONS.map((r) => {
                  const on = mine === r.emoji;
                  return (
                    <button
                      key={r.emoji}
                      type="button"
                      aria-pressed={on}
                      aria-label={(on ? "Remove " : "") + r.label + " reaction"}
                      onClick={() => react(r.emoji)}
                      className={"inline-flex size-11 items-center justify-center rounded-full text-xl transition-transform active:scale-90 " + (on ? "bg-[#059669]" : "bg-white/10")}
                    >
                      <span aria-hidden="true">{r.glyph}</span>
                    </button>
                  );
                })}
                <span className="ml-auto text-xs text-[#A3A098]">{count}</span>
              </div>
              <form
                className="flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  sendReply();
                }}
              >
                <label className="sr-only" htmlFor={"user-story-reply-" + story.id}>
                  Reply to story
                </label>
                <input
                  id={"user-story-reply-" + story.id}
                  value={draft}
                  maxLength={STORY_REPLY_MAX}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder={"Reply to " + group.displayName + "…"}
                  className="min-h-11 min-w-0 flex-1 rounded-full border border-white/20 bg-white/5 px-4 text-sm text-[#F5F2EB] placeholder:text-[#A3A098] focus:border-[#C5A880] focus:outline-none"
                />
                <button type="submit" aria-label="Send reply" className="inline-flex size-11 items-center justify-center rounded-full bg-[#059669] text-[#121212] hover:bg-[#10B981]">
                  <Send className="size-5" aria-hidden="true" />
                </button>
              </form>
            </>
          )}
          {story.isOwner && replies.length > 0 && (
            <ul className="max-h-28 space-y-1 overflow-y-auto text-xs" aria-label="Replies">
              {replies.map((r) => (
                <li key={r.id} className="rounded-lg bg-white/5 px-2 py-1">
                  <span className="font-semibold text-[#C5A880]">{r.displayName || r.handle || "Member"}</span> {r.body}
                </li>
              ))}
            </ul>
          )}
          <p className="min-h-4 text-xs text-[#A3A098]" aria-live="polite">
            {status}
          </p>
        </div>
      </div>
    </div>
  );
}
