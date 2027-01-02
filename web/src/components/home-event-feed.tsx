"use client";

import { InfiniteSentinel } from "@/components/infinite-sentinel";
import { canLoop, hasInfiniteMore, infiniteItems, nextInfiniteCount } from "@/lib/infinite-items";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Bookmark, Building2, ChevronLeft, ChevronRight, Heart, LocateFixed, MapPin, MessageCircle, Repeat2, Share2, X } from "lucide-react";
import { WelcomePlaceBanner, rememberLocationDenied, rememberLocationGranted, useGrantedGpsOnLoad, useWelcomePlace } from "@/components/welcome-place";
import { gpsLocation } from "@/lib/welcome-place";
import type { IpLocation } from "@/lib/geo-ip";
import { placeLabel } from "@/lib/public-discovery";
import { toFeedEvent } from "@/lib/home-feed";
import {
  DEFAULT_RADIUS_KM,
  displayPlace,
  LOCATION_PRIVACY_NOTE,
  MIN_LOCAL_EVENTS,
  RADIUS_OPTIONS,
  cityPills,
  effectiveRadius,
  eventsGeoQuery,
  partitionByLocation,
  readStoredLocation,
  roundCoord,
  saveStoredLocation,
  type ExploreLocation,
  type RadiusPreset,
} from "@/lib/explore-interest";
import { api, getToken, getUser, money, rememberInterest, safeNext, SESSION_EVENT, when } from "@/lib/api";
import { eventBlurb, nativeShare } from "@/lib/share";
import { isExternal } from "@/lib/listing";
import { feedOrder, feedTicketAction, storyEvents, type FeedEvent } from "@/lib/home-feed";
import { Banner } from "@/components/banner";
import { useLocalReaction, useSignedInId, useStoryLike, useStoryReplies } from "@/components/reactions";
import { EventCard } from "@/components/events/EventCard";
import { MentionText, SendEventButton } from "@/components/social-phases-ui";
import { HomeCommunityPosts } from "@/components/home-community-posts";
import { RepostModal, type RepostTarget } from "@/components/repost-share-modals";
import { commentLinkLabel } from "@/lib/feed-card";
import { UserStoriesStripItems } from "@/components/user-stories";
import type { Event } from "@/types/event";
import { cleanReply, REACTIONS, reactionLabel, REPLY_MAX, type ReactionEmoji } from "@/lib/reactions";
import {
  EVENT_COMMENT_MAX,
  batchIds,
  countLabel,
  emptyEngagement,
  engagementMap,
  engagementsPath,
  normaliseEngagement,
  optimisticToggle,
  signInToEngageHref,
  withCommentCount,
  cleanEventComment,
  type EngageKind,
  type EventComment,
  type EventEngagement,
} from "@/lib/event-engagement";

const PAGE = 8;
function eventPath(e: { slug: string }) {
  return "/events/" + encodeURIComponent(e.slug);
}


const iconBtn = "inline-flex size-11 items-center justify-center rounded-full text-paper hover:bg-raised focus-visible:outline focus-visible:outline-2";

type EngagementContextValue = {
  get: (eventId: string) => EventEngagement;
  toggle: (eventId: string, kind: EngageKind) => Promise<void>;
  setCommentCount: (eventId: string, n: number) => void;
  signedIn: boolean;
};

const EngagementContext = createContext<EngagementContextValue | null>(null);

/** Loads server counts and the viewer's own Like/Save/Going for the events on screen, in batches. */
function EngagementProvider({ ids, children }: { ids: string[]; children: ReactNode }) {
  const [map, setMap] = useState<Record<string, EventEngagement>>({});
  const [signedIn, setSignedIn] = useState(false);
  const loaded = useRef<Set<string>>(new Set());
  const key = ids.join(",");

  useEffect(() => {
    const refreshSession = () => setSignedIn(!!getToken());
    refreshSession();
    window.addEventListener(SESSION_EVENT, refreshSession);
    return () => window.removeEventListener(SESSION_EVENT, refreshSession);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const missing = key.split(",").filter((id) => id && !loaded.current.has(id));
    if (missing.length === 0) return;
    for (const batch of batchIds(missing)) {
      api<unknown>(engagementsPath(batch))
        .then((res) => {
          if (cancelled) return;
          const next = engagementMap(res);
          for (const id of batch) loaded.current.add(id);
          setMap((prev) => ({ ...prev, ...next }));
        })
        .catch(() => {
          // Counts are a nice-to-have; the buttons still work and will sync on the next toggle.
        });
    }
    return () => {
      cancelled = true;
    };
  }, [key, signedIn]);

  // Signing in or out changes the viewer's flags, so reload everything.
  const lastSignedIn = useRef<boolean | null>(null);
  useEffect(() => {
    if (lastSignedIn.current !== null && lastSignedIn.current !== signedIn) loaded.current = new Set();
    lastSignedIn.current = signedIn;
  }, [signedIn]);

  const value = useMemo<EngagementContextValue>(
    () => ({
      signedIn,
      get: (eventId) => map[eventId] || emptyEngagement(eventId),
      setCommentCount: (eventId, n) => setMap((prev) => ({ ...prev, [eventId]: withCommentCount(prev[eventId] || emptyEngagement(eventId), n) })),
      toggle: async (eventId, kind) => {
        const before = map[eventId] || emptyEngagement(eventId);
        setMap((prev) => ({ ...prev, [eventId]: optimisticToggle(prev[eventId] || emptyEngagement(eventId), kind) }));
        try {
          const res = await api<unknown>("/api/v1/events/" + encodeURIComponent(eventId) + "/engage", {
            method: "POST",
            body: JSON.stringify({ kind }),
          });
          const server = normaliseEngagement(res, eventId);
          setMap((prev) => ({ ...prev, [eventId]: server }));
        } catch (err) {
          setMap((prev) => ({ ...prev, [eventId]: before }));
          throw err;
        }
      },
    }),
    [map, signedIn],
  );
  return <EngagementContext.Provider value={value}>{children}</EngagementContext.Provider>;
}

function useEngagement(eventId: string) {
  const ctx = useContext(EngagementContext);
  const router = useRouter();
  const state = ctx ? ctx.get(eventId) : emptyEngagement(eventId);
  const signedIn = ctx ? ctx.signedIn : false;
  const [busy, setBusy] = useState(false);
  const toggle = async (kind: EngageKind, reason: "like" | "save" | "going") => {
    if (!getToken()) {
      router.push(signInToEngageHref(reason));
      return;
    }
    if (!ctx || busy) return;
    setBusy(true);
    try {
      await ctx.toggle(eventId, kind);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save that. Please try again.");
    } finally {
      setBusy(false);
    }
  };
  return { state, signedIn, busy, toggle, setCommentCount: ctx?.setCommentCount };
}

function Count({ n }: { n: number }) {
  if (n <= 0) return null;
  return <span className="-ml-1.5 pr-1 text-xs font-semibold tabular-nums text-muted">{n > 999 ? "999+" : n}</span>;
}

function LikeButton({ event }: { event: FeedEvent }) {
  const { state, toggle } = useEngagement(event.id);
  const on = state.liked;
  return (
    <>
      <button
        type="button"
        aria-pressed={on}
        aria-label={(on ? "Unlike " : "Like ") + event.title + (state.likeCount ? ", " + countLabel(state.likeCount, "like", "likes") : "")}
        title={on ? "Liked" : "Like"}
        onClick={() => void toggle("LIKE", "like")}
        className={iconBtn}
      >
        <Heart className={"size-6 " + (on ? "fill-[var(--action-text)] text-[var(--action-text)]" : "")} aria-hidden="true" />
      </button>
      <Count n={state.likeCount} />
    </>
  );
}

function SaveButton({ event }: { event: FeedEvent }) {
  const { state, toggle } = useEngagement(event.id);
  const on = state.saved;
  return (
    <span className="ml-auto inline-flex items-center">
      <button
        type="button"
        aria-pressed={on}
        aria-label={(on ? "Remove " + event.title + " from saved" : "Save " + event.title) + (state.saveCount ? ", " + countLabel(state.saveCount, "save", "saves") : "")}
        title={on ? "Saved" : "Save"}
        onClick={() => void toggle("SAVE", "save")}
        className={iconBtn}
      >
        <Bookmark className={"size-6 " + (on ? "fill-[var(--action-text)] text-[var(--action-text)]" : "")} aria-hidden="true" />
      </button>
      <Count n={state.saveCount} />
    </span>
  );
}

/** Repost an event to your feed as a Social Post linked to the event (same Repost sheet as Social Posts). */
function RepostEventButton({ event }: { event: FeedEvent }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reposted, setReposted] = useState(false);
  const target: RepostTarget = {
    kind: "event",
    id: event.id,
    title: event.title,
    subtitle: [event.venueName, event.city].filter(Boolean).join(" · ") || undefined,
  };
  return (
    <>
      <button
        type="button"
        aria-pressed={reposted}
        aria-label={(reposted ? "Reposted " : "Repost ") + event.title + (reposted ? " to your feed" : "")}
        title={reposted ? "Reposted" : "Repost"}
        onClick={() => {
          if (!getToken()) {
            router.push("/login?next=" + encodeURIComponent(safeNext("/")) + "&reason=repost");
            return;
          }
          setOpen(true);
        }}
        className={iconBtn}
      >
        <Repeat2
          className={"size-6 " + (reposted ? "text-[#059669] [[data-theme=light]_&]:text-[#047857]" : "")}
          aria-hidden="true"
        />
      </button>
      <RepostModal
        open={open}
        onClose={() => setOpen(false)}
        target={target}
        successMessage="Reposted to your feed"
        onReposted={() => setReposted(true)}
      />
    </>
  );
}

function ShareButton({ event }: { event: FeedEvent }) {
  return (
    <button
      type="button"
      aria-label={"Share " + event.title}
      title="Share"
      className={iconBtn}
      onClick={() => {
        const url = window.location.origin + eventPath(event);
        nativeShare({ title: event.title, text: eventBlurb(event.title, when(event.startDateTime), url), url })
          .then((mode) => {
            if (mode === "copied") toast.success("Link copied");
          })
          .catch(() => {});
      }}
    >
      <Share2 className="size-6" aria-hidden="true" />
    </button>
  );
}

/** Interested uses the real Azantix interest API, the same as the event page. No count is shown here. */
function InterestedButton({ event }: { event: FeedEvent }) {
  const router = useRouter();
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);
  async function mark() {
    if (!getToken()) {
      rememberInterest(event.id);
      router.push("/login?next=" + encodeURIComponent(safeNext(eventPath(event))) + "&reason=interest");
      return;
    }
    setBusy(true);
    try {
      const res = await api<{ interested: boolean }>("/api/v1/events/" + event.id + "/interest", {
        method: "POST",
        body: JSON.stringify({ interested: !on }),
      });
      setOn(!!res.interested);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <button
      type="button"
      aria-pressed={on}
      disabled={busy}
      aria-label={(on ? "Interested in " : "Mark interested: ") + event.title}
      onClick={mark}
      className={"min-h-11! flex-1 rounded-full border text-sm font-semibold " + (on ? "border-gold text-gold" : "border-line text-paper")}
    >
      {on ? "Interested ✓" : "Interested"}
    </button>
  );
}

/** Going is saved on the server for the signed-in account, with a live count of everyone going. */
function GoingButton({ event }: { event: FeedEvent }) {
  const { state, toggle } = useEngagement(event.id);
  const going = { on: state.going };
  return (
    <button
      type="button"
      aria-pressed={going.on}
      aria-label={(going.on ? "Going ✓: " : "Going: ") + event.title + (state.goingCount ? ", " + countLabel(state.goingCount, "person going", "people going") : "")}
      title={going.on ? "You are going" : "Going"}
      onClick={() => void toggle("GOING", "going")}
      className={"min-h-11! flex-1 rounded-full text-sm font-semibold " + (going.on ? "bg-action text-action-fg" : "border border-line text-paper")}
    >
      {going.on ? "Going ✓" : "Going"}
      {state.goingCount > 0 && <span className="ml-1.5 tabular-nums opacity-90">· {state.goingCount}</span>}
    </button>
  );
}

/** Gold Follow for a real Azantix organiser. External listings are posted by Azantix, so there is nobody to follow. */
function FollowPill({ organizerId, name, returnPath }: { organizerId: string; name: string; returnPath: string }) {
  const router = useRouter();
  const [on, setOn] = useState(false);
  async function toggle() {
    if (!getToken()) {
      router.push("/login?next=" + encodeURIComponent(safeNext(returnPath)) + "&reason=follow");
      return;
    }
    try {
      const res = await api<{ following: boolean }>("/api/v1/organizers/" + organizerId + "/follow", { method: on ? "DELETE" : "POST" });
      setOn(res.following);
    } catch (err) {
      toast.error((err as Error).message);
    }
  }
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={toggle}
      className={"min-h-11 shrink-0 rounded-full px-4 text-sm font-semibold " + (on ? "border border-line bg-raised text-paper" : "bg-action text-action-fg")}
    >
      {on ? "Following" : "Follow"}
      <span className="sr-only"> {name}</span>
    </button>
  );
}

function commentTime(iso?: string | null) {
  if (!iso) return "";
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return "";
  const mins = Math.max(0, Math.round((Date.now() - t) / 60000));
  if (mins < 1) return "now";
  if (mins < 60) return mins + "m";
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return hrs + "h";
  return Math.round(hrs / 24) + "d";
}

/** Comments on an event post, stored on the server so everyone sees them. */
function PostComments({ event, open, onOpen }: { event: FeedEvent; open: boolean; onOpen: () => void }) {
  const { state, setCommentCount } = useEngagement(event.id);
  const router = useRouter();
  const [comments, setComments] = useState<EventComment[] | null>(null);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    const refresh = () => setSignedIn(!!getToken());
    refresh();
    window.addEventListener(SESSION_EVENT, refresh);
    return () => window.removeEventListener(SESSION_EVENT, refresh);
  }, []);

  useEffect(() => {
    if (!open || comments !== null) return;
    let cancelled = false;
    api<{ comments?: EventComment[]; commentCount?: number }>("/api/v1/events/" + encodeURIComponent(event.id) + "/comments")
      .then((res) => {
        if (cancelled) return;
        setComments(Array.isArray(res.comments) ? res.comments : []);
        if (typeof res.commentCount === "number") setCommentCount?.(event.id, res.commentCount);
      })
      .catch((err) => {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : "Could not load comments.");
      });
    return () => {
      cancelled = true;
    };
  }, [open, comments, event.id, setCommentCount]);

  async function submit() {
    const body = cleanEventComment(draft);
    if (!body || sending) return;
    if (!getToken()) {
      router.push(signInToEngageHref("comment"));
      return;
    }
    setSending(true);
    try {
      const res = await api<{ comment: EventComment; commentCount: number }>("/api/v1/events/" + encodeURIComponent(event.id) + "/comments", {
        method: "POST",
        body: JSON.stringify({ body }),
      });
      setComments((prev) => [...(prev || []), res.comment]);
      setCommentCount?.(event.id, res.commentCount);
      setDraft("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not post your comment.");
    } finally {
      setSending(false);
    }
  }

  async function remove(comment: EventComment) {
    const before = comments;
    setComments((prev) => (prev || []).filter((c) => c.id !== comment.id));
    try {
      const res = await api<{ commentCount: number }>(
        "/api/v1/events/" + encodeURIComponent(event.id) + "/comments/" + encodeURIComponent(comment.id),
        { method: "DELETE" },
      );
      setCommentCount?.(event.id, res.commentCount);
    } catch (err) {
      setComments(before);
      toast.error(err instanceof Error ? err.message : "Could not delete that comment.");
    }
  }

  const total = state.commentCount;
  return (
    <div className="space-y-2">
      {!open && (
        <button type="button" onClick={onOpen} className="text-sm text-muted hover:text-paper">
          {commentLinkLabel(total)}
        </button>
      )}
      {open && (
        <div className="space-y-2">
          {loadError && <p role="alert" className="text-sm text-red-500">{loadError}</p>}
          <ul className="space-y-2 text-sm" aria-label={"Comments on " + event.title}>
            {comments === null && !loadError && <li className="text-muted">Loading comments…</li>}
            {comments?.map((c) => {
              const name = c.handle ? "@" + c.handle : c.displayName || "Azantix member";
              return (
                <li key={c.id} className="flex items-start gap-2">
                  <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center overflow-hidden rounded-full bg-raised text-[10px] font-semibold text-muted">
                    {c.avatarUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={c.avatarUrl} alt="" className="size-full object-cover" />
                    ) : (
                      (c.displayName || c.handle || "A").slice(0, 1).toUpperCase()
                    )}
                  </span>
                  <p className="min-w-0 flex-1">
                    {c.handle ? (
                      <Link href={"/u/" + encodeURIComponent(c.handle)} className="font-semibold text-paper hover:underline">
                        {name}
                      </Link>
                    ) : (
                      <span className="font-semibold text-paper">{name}</span>
                    )}{" "}
                    <MentionText text={c.body} />{" "}
                    <span className="text-xs text-muted">{commentTime(c.createdAt)}</span>
                  </p>
                  {(c.canDelete || c.isOwner) && (
                    <button type="button" onClick={() => void remove(c)} className="shrink-0 text-xs text-muted hover:text-red-500" aria-label="Delete your comment">
                      Delete
                    </button>
                  )}
                </li>
              );
            })}
            {comments !== null && comments.length === 0 && <li className="text-muted">Be the first to comment.</li>}
          </ul>
          {signedIn ? (
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                void submit();
              }}
            >
              <label className="sr-only" htmlFor={"post-comment-" + event.id}>
                Comment on {event.title}
              </label>
              <input
                id={"post-comment-" + event.id}
                value={draft}
                maxLength={EVENT_COMMENT_MAX}
                autoFocus
                enterKeyHint="send"
                autoComplete="off"
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Add a comment"
                className="min-h-11 flex-1 rounded-full border border-line bg-raised px-4 text-sm text-paper"
              />
              <button type="submit" disabled={sending || !cleanEventComment(draft)} className="min-h-11 rounded-full px-3 text-sm font-semibold text-gold disabled:opacity-50">
                Post
              </button>
            </form>
          ) : (
            <Link href={signInToEngageHref("comment")} className="inline-flex min-h-11 items-center text-sm font-semibold text-gold">
              Sign in to comment
            </Link>
          )}
        </div>
      )}
    </div>
  );
}

function TicketLink({ event }: { event: FeedEvent }) {
  const action = feedTicketAction(event, (n) => money(n, event.currency || "ZAR"));
  const cls = "inline-flex min-h-11 items-center text-sm font-semibold text-gold hover:underline";
  if (action.external) {
    return (
      <a href={action.href} target="_blank" rel="noopener noreferrer nofollow" aria-label={action.label.replace(" ↗", "") + " for " + event.title + " (opens the official seller in a new tab)"} className={cls}>
        {action.label}
      </a>
    );
  }
  return (
    <Link href={action.href} className={cls}>
      {action.label}
    </Link>
  );
}

/**
 * Heart, the four emoji reactions and a reply box for one story, like the Azantix social preview.
 * Everything is kept on this device only, per signed-in account, like feed likes. Signed-out visitors
 * get a sign-in link instead, the same rule as LikeButton.
 */
function StoryReactions({ story }: { story: FeedEvent }) {
  const userId = useSignedInId();
  const like = useStoryLike(story.id);
  const reaction = useLocalReaction("story", story.id);
  const { replies, add } = useStoryReplies(story.id);
  const [draft, setDraft] = useState("");
  const [burst, setBurst] = useState<{ emoji: string; n: number } | null>(null);
  const [status, setStatus] = useState("");
  useEffect(() => {
    setDraft("");
    setStatus("");
    setBurst(null);
  }, [story.id]);
  useEffect(() => {
    if (!burst) return;
    const t = window.setTimeout(() => setBurst(null), 800);
    return () => window.clearTimeout(t);
  }, [burst]);

  if (userId === undefined) return <div className="min-h-[6.25rem]" aria-hidden="true" />;
  if (!userId) {
    return (
      <Link
        href={"/login?next=" + encodeURIComponent("/")}
        className="inline-flex min-h-11 items-center gap-2 rounded-full bg-white/10 px-4 text-sm font-semibold text-paper"
        aria-label={"Sign in to react or reply to " + story.title}
      >
        <Heart className="size-5" aria-hidden="true" /> Sign in to react or reply
      </Link>
    );
  }

  const pop = (emoji: string) => setBurst((b) => ({ emoji, n: (b?.n ?? 0) + 1 }));
  const react = (emoji: ReactionEmoji) => {
    const next = reaction.pick(emoji);
    if (next) pop(next);
    setStatus(next ? "You reacted " + reactionLabel(next) : "Reaction removed");
  };
  const send = () => {
    const text = cleanReply(draft);
    if (!text) return;
    if (add(text)) {
      setDraft("");
      setStatus("Reply saved on this device");
    }
  };
  const last = replies[replies.length - 1];

  return (
    <div className="space-y-2">
      {burst && (
        <span key={burst.n} aria-hidden="true" className="story-burst pointer-events-none fixed left-1/2 top-1/2 z-[70] text-7xl">
          {burst.emoji}
        </span>
      )}
      <div className="flex items-center gap-2" role="group" aria-label={"React to " + story.title}>
        <button
          type="button"
          aria-pressed={like.on}
          aria-label={like.on ? "Remove love from this story" : "Love this story"}
          onClick={() => {
            if (like.toggle()) {
              pop("❤️");
              setStatus("You loved this story");
            } else setStatus("Love removed");
          }}
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-white/10 text-paper"
        >
          <Heart className={"size-6 " + (like.on ? "fill-gold text-gold" : "")} aria-hidden="true" />
        </button>
        {REACTIONS.map((item) => {
          const on = reaction.value === item.emoji;
          return (
            <button
              key={item.label}
              type="button"
              aria-pressed={on}
              aria-label={on ? "Remove " + item.label + " reaction" : "React with " + item.label}
              onClick={() => react(item.emoji)}
              className={"inline-flex size-11 shrink-0 items-center justify-center rounded-full text-xl transition-transform active:scale-90 " + (on ? "bg-action text-action-fg" : "bg-white/10")}
            >
              <span aria-hidden="true">{item.emoji}</span>
            </button>
          );
        })}
      </div>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <label className="sr-only" htmlFor={"story-reply-" + story.id}>
          Reply to story
        </label>
        <input
          id={"story-reply-" + story.id}
          value={draft}
          maxLength={REPLY_MAX}
          enterKeyHint="send"
          autoComplete="off"
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Reply to story"
          className="min-h-11 min-w-0 flex-1 rounded-full border border-white/25 bg-transparent px-4 text-base text-paper placeholder:text-muted"
        />
        <button type="submit" disabled={!draft.trim()} className="min-h-11 shrink-0 rounded-full bg-action px-4 text-sm font-semibold text-action-fg disabled:opacity-60">
          Send
        </button>
      </form>
      <p className="min-h-4 text-xs text-muted" aria-live="polite">
        {status ? status : last ? (<>Your last reply: <MentionText text={last.text} /></>) : "Reactions and replies stay private on this device."}
      </p>
    </div>
  );
}

/** Keeps the story viewer inside the visible area when a phone keyboard opens. */
function useVisibleHeight() {
  const [h, setH] = useState<number | null>(null);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const update = () => setH(Math.round(vv.height));
    update();
    vv.addEventListener("resize", update);
    return () => vv.removeEventListener("resize", update);
  }, []);
  return h;
}

/** Full-screen story viewer for real event posters, with reactions and replies kept on this device. */
function StoryViewer({ stories, index, onIndex, onClose }: { stories: FeedEvent[]; index: number; onIndex: (i: number) => void; onClose: () => void }) {
  const story = stories[index];
  const closeRef = useRef<HTMLButtonElement>(null);
  const height = useVisibleHeight();
  useEffect(() => {
    closeRef.current?.focus();
  }, []);
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") onClose();
      // While typing a reply, arrow keys move the cursor instead of changing story.
      const typing = ev.target instanceof HTMLElement && (ev.target.tagName === "INPUT" || ev.target.tagName === "TEXTAREA");
      if (typing) return;
      if (ev.key === "ArrowRight" && index < stories.length - 1) onIndex(index + 1);
      if (ev.key === "ArrowLeft" && index > 0) onIndex(index - 1);
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [index, stories.length, onClose, onIndex]);
  if (!story) return null;
  const place = [story.venueName, story.city].filter(Boolean).join(" · ");
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={"Story: " + story.title}
      className="ig-story fixed inset-x-0 top-0 z-[60] flex h-dvh flex-col bg-black text-paper"
      style={height ? { height } : undefined}
    >
      <div className="mx-auto flex h-full w-full max-w-md flex-col">
        <div className="flex gap-1 px-3 pt-3" aria-hidden="true">
          {stories.map((s, i) => (
            <span key={s.id} className={"h-0.5 flex-1 rounded-full " + (i <= index ? "bg-gold" : "bg-white/30")} />
          ))}
        </div>
        <div className="flex items-center justify-between gap-2 px-3 py-2">
          <p className="min-w-0 truncate text-sm font-semibold">{story.title}</p>
          <button ref={closeRef} type="button" onClick={onClose} aria-label="Close story" className={iconBtn}>
            <X className="size-6" aria-hidden="true" />
          </button>
        </div>
        <div className="relative min-h-0 flex-1 bg-black">
          <Banner src={story.bannerImageUrl} title={story.title} className="h-full" size="hero" fit="contain" />
          {index > 0 && (
            <button type="button" onClick={() => onIndex(index - 1)} aria-label="Previous story" className="absolute left-2 top-1/2 inline-flex size-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/60 text-white">
              <ChevronLeft className="size-6" aria-hidden="true" />
            </button>
          )}
          {index < stories.length - 1 && (
            <button type="button" onClick={() => onIndex(index + 1)} aria-label="Next story" className="absolute right-2 top-1/2 inline-flex size-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/60 text-white">
              <ChevronRight className="size-6" aria-hidden="true" />
            </button>
          )}
        </div>
        <div className="max-h-[55%] shrink-0 space-y-2 overflow-y-auto px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <p className="text-sm text-muted">
            <time dateTime={story.startDateTime}>{when(story.startDateTime)}</time>
            {place && <> · {place}</>}
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <TicketLink event={story} />
            <Link href={eventPath(story)} className="inline-flex min-h-11 items-center rounded-full border border-line px-4 text-sm font-semibold text-paper">
              View event
            </Link>
          </div>
          <StoryReactions story={story} />
        </div>
      </div>
    </div>
  );
}

function TicketSelect({ event }: { event: FeedEvent }) {
  const tickets = (event.ticketTypes || []).filter((ticket) => !ticket.soldOut);
  const [id, setId] = useState(tickets[0]?.id || "");
  if (tickets.length === 0) return null;
  return (
    <label className="block text-sm">
      <span className="mb-1 block text-muted">Available tickets</span>
      <select
        value={id}
        onChange={(e) => setId(e.target.value)}
        aria-label={"Available tickets for " + event.title}
        className="min-h-11 w-full rounded-2xl border border-line bg-input px-3 text-paper"
      >
        {tickets.map((ticket, index) => {
          const price = Number(ticket.price);
          const label = (ticket.name || "Ticket") + " · " + (price === 0 ? "Free" : "R" + price) + (ticket.quantityAvailable != null ? " · " + ticket.quantityAvailable + " left" : "");
          return (
            <option key={ticket.id || index} value={ticket.id || String(index)}>
              {label}
            </option>
          );
        })}
      </select>
    </label>
  );
}

/**
 * Home feed poster. Renders at the poster's natural aspect ratio, full width, capped in height,
 * with object-contain on a neutral backdrop, so wide landscape banners (e.g. "THE PROTEAS VS ENGLAND")
 * always show their full headline instead of being cropped by a fixed 4:5 object-cover frame.
 * Portrait and square posters still span the full width edge to edge.
 */
function FeedPoster({ src, title }: { src?: string | null; title: string }) {
  const [broken, setBroken] = useState(false);
  if (!src || broken) {
    return <Banner src={undefined} title={title} className="feed-post-photo aspect-[4/5] h-auto" size="hero" />;
  }
  return (
    <div className="flex w-full items-center justify-center bg-raised">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={"Poster for " + title}
        loading="lazy"
        decoding="async"
        onError={() => setBroken(true)}
        data-testid="feed-event-poster"
        className="feed-post-photo block h-auto max-h-[520px] w-full object-contain"
      />
    </div>
  );
}

function FeedPost({ event, loopStart = false }: { event: FeedEvent; loopStart?: boolean }) {
  const page = eventPath(event);
  const external = isExternal(event);
  const action = feedTicketAction(event, (n) => money(n, event.currency || "ZAR"));
  const organiser = !external && event.organizer?.id && event.organizer.businessName ? event.organizer : null;
  const account = organiser?.businessName || event.title;
  const [commentsOpen, setCommentsOpen] = useState(false);
  return (
    <article className="border-b border-line pb-4" aria-label={event.title} data-infinite-loop-start={loopStart ? "" : undefined}>
      <header className="flex items-center gap-3 px-4 py-3">
        <Link href={page} className="size-11 shrink-0 overflow-hidden rounded-full bg-gold p-0.5" aria-hidden="true" tabIndex={-1}>
          <Banner src={event.bannerImageUrl} title={event.title} className="h-full rounded-full" size="thumb" />
        </Link>
        <div className="min-w-0 flex-1">
          <Link href={organiser?.slug ? "/o/" + organiser.slug : page} className="block truncate font-semibold text-paper hover:underline">
            {account}
          </Link>
          <p className="flex min-w-0 items-center gap-1 truncate text-sm text-muted">
            {event.venueName && (
              <>
                <span className="truncate">{event.venueName}</span>
                <Building2 className="size-3.5 shrink-0" aria-hidden="true" />
              </>
            )}
            {event.city && <span className="truncate">· {event.city}</span>}
          </p>
        </div>
        {organiser?.id && <FollowPill organizerId={organiser.id} name={organiser.businessName} returnPath={page} />}
      </header>
      <Link href={page} className="block bg-raised" aria-label={"Open " + event.title}>
        {/* On phones the photo is capped so the like row and Interested / Going sit above the fixed bottom tabs on first view. */}
        <FeedPoster src={event.bannerImageUrl} title={event.title} />
      </Link>
      <div className="flex items-center gap-1 px-2 pt-2">
        <LikeButton event={event} />
        <button type="button" onClick={() => setCommentsOpen(true)} aria-label={"Comment on " + event.title} title="Comment" className={iconBtn}>
          <MessageCircle className="size-6" aria-hidden="true" />
        </button>
        <RepostEventButton event={event} />
        <SendEventButton eventId={event.id} eventTitle={event.title} returnPath="/" compact feedIcon />
        <ShareButton event={event} />
        <SaveButton event={event} />
      </div>
      <div className="space-y-3 px-4">
        <div className="flex gap-2">
          <InterestedButton event={event} />
          <GoingButton event={event} />
        </div>
        <p className="text-sm">
          <Link href={page} className="font-semibold text-paper hover:underline">
            {event.title}
          </Link>{" "}
          <span className="text-muted">
            <time dateTime={event.startDateTime}>{when(event.startDateTime)}</time>
          </span>
        </p>
        <p className="flex flex-wrap items-center gap-x-3 text-sm">
          <TicketLink event={event} />
          {external && <span className="text-muted">{action.note}</span>}
          {!external && action.note && <span className="text-muted">{action.note}</span>}
        </p>
        <TicketSelect event={event} />
        <PostComments event={event} open={commentsOpen} onOpen={() => setCommentsOpen(true)} />
      </div>
    </article>
  );
}

function toCard(event: FeedEvent): Event {
  const tickets = (event.ticketTypes || []).map((ticket, index) => ({
    id: ticket.id || event.id + "-" + index,
    name: ticket.name || "Ticket",
    price: Number(ticket.price),
    available: ticket.quantityAvailable ?? null,
    soldOut: !!ticket.soldOut,
  }));
  const prices = tickets.filter((ticket) => !ticket.soldOut).map((ticket) => ticket.price);
  return {
    id: event.id,
    title: event.title,
    flyerUrl: event.bannerImageUrl || "",
    organizerName: event.organizer?.businessName || "[ORGANIZER NAME]",
    startsAt: event.startDateTime,
    venueName: event.venueName,
    city: event.city,
    priceFrom: prices.length ? Math.min(...prices) : null,
    ticketUrl: "/events/" + encodeURIComponent(event.slug),
    tickets,
    likes: 0,
    comments: 0,
    going: 0,
    interested: 0,
    isLiked: false,
    isSaved: false,
    isInterested: false,
    isGoing: false,
  };
}

/**
 * Instagram-style home feed, laid out like the Azantix social preview, built from real upcoming events:
 * a stories row of real posters, then photo-first posts with like, reviews, share, save, Interested and Going.
 */
function homeDefaultLocation(ip: IpLocation | null | undefined): ExploreLocation {
  if (ip?.city) return { mode: "city", city: ip.city, radiusKm: DEFAULT_RADIUS_KM };
  return { mode: "all" };
}

export function HomeEventFeed({
  events,
  initialNearbyEvents = [],
  initialIpLocation = null,
}: {
  events: FeedEvent[];
  initialNearbyEvents?: FeedEvent[];
  initialIpLocation?: IpLocation | null;
}) {
  const initialLoc = useMemo(() => homeDefaultLocation(initialIpLocation), [initialIpLocation]);
  const [location, setLocation] = useState<ExploreLocation>(initialLoc);
  const [localEvents, setLocalEvents] = useState<FeedEvent[]>(events);
  const [nearbyEvents, setNearbyEvents] = useState<FeedEvent[]>(initialNearbyEvents);
  const [loadingGeo, setLoadingGeo] = useState(false);
  const [locating, setLocating] = useState(false);
  const [locationNote, setLocationNote] = useState("");
  const [shown, setShown] = useState(PAGE);
  const [open, setOpen] = useState<number | null>(null);
  const loadedGeoKey = useRef(eventsGeoQuery(initialLoc, { includeNearby: true }));
  const allKnownEvents = useRef<FeedEvent[]>([...events, ...initialNearbyEvents]);

  const locationRevision = useRef(0);
  const currentLocation = useRef(location);
  useEffect(() => {
    currentLocation.current = location;
  }, [location]);
  const applyLocation = (next: ExploreLocation, persist = true) => {
    locationRevision.current++;
    setLocation(next);
    setShown(PAGE);
    if (persist) saveStoredLocation(next);
  };

  useEffect(() => {
    const saved = readStoredLocation();
    if (saved) setLocation(saved);
  }, []);
  const welcomeState = useWelcomePlace(location, setLocation);

  const geoKey = useMemo(() => eventsGeoQuery(location, { includeNearby: true }), [location]);
  useEffect(() => {
    if (geoKey === loadedGeoKey.current) return;
    const controller = new AbortController();
    setLoadingGeo(true);
    const url = geoKey ? "/api/v1/events?" + geoKey : "/api/v1/events";
    fetch(url, { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error("API " + res.status))))
      .then((data: { events?: Parameters<typeof toFeedEvent>[0][]; nearbyEvents?: Parameters<typeof toFeedEvent>[0][] }) => {
        const nextLocal = (data.events || []).map(toFeedEvent);
        const hasServerNearby = Array.isArray(data.nearbyEvents);
        let nextNearby = hasServerNearby ? (data.nearbyEvents || []).map(toFeedEvent) : [];
        if (location.mode === "all") {
          allKnownEvents.current = nextLocal;
        } else if (!hasServerNearby && nextLocal.length < MIN_LOCAL_EVENTS && allKnownEvents.current.length > 0) {
          const part = partitionByLocation(allKnownEvents.current, location, MIN_LOCAL_EVENTS);
          const localIds = new Set(nextLocal.map((e) => e.id));
          nextNearby = part.nearby.filter((e) => !localIds.has(e.id));
        }
        loadedGeoKey.current = geoKey;
        setLocalEvents(nextLocal);
        setNearbyEvents(nextNearby);
        setLoadingGeo(false);
      })
      .catch((err) => {
        if (err?.name === "AbortError") return;
        const part = partitionByLocation(allKnownEvents.current, location, MIN_LOCAL_EVENTS);
        setLocalEvents(part.local);
        setNearbyEvents(part.nearby);
        setLoadingGeo(false);
      });
    return () => controller.abort();
  }, [geoKey, location]);

  const detect = (silent = false) => {
    const fallbackCity = initialIpLocation?.city;
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      if (silent) return;
      rememberLocationDenied();
      setLocationNote(
        fallbackCity
          ? "Location is unavailable here. Showing " + fallbackCity + " — or pick a city above."
          : "Location is not available in this browser. Pick a city above.",
      );
      return;
    }
    if (!silent) setLocating(true);
    const revision = locationRevision.current;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        rememberLocationGranted();
        if (silent && revision !== locationRevision.current) return;
        const point = { lat: roundCoord(pos.coords.latitude), lng: roundCoord(pos.coords.longitude) };
        const active = silent ? currentLocation.current : location;
        const radiusKm = effectiveRadius(active) ?? DEFAULT_RADIUS_KM;
        applyLocation(gpsLocation(point, radiusKm, readStoredLocation() ?? active, allKnownEvents.current));
        setLocating(false);
        if (!silent) setLocationNote("Showing events within " + radiusKm + " km of your location.");
      },
      (error) => {
        if (error.code === 1) rememberLocationDenied();
        setLocating(false);
        if (silent) return;
        if (fallbackCity && location.mode === "all") {
          applyLocation({ mode: "city", city: fallbackCity, radiusKm: DEFAULT_RADIUS_KM }, false);
          setLocationNote("Location permission is off. Showing " + fallbackCity + " — or pick any city above.");
        } else if (location.mode !== "all") {
          setLocationNote("Location permission is off. Showing " + displayPlace(location) + " — or pick another city above.");
        } else {
          setLocationNote("Location permission is off. Pick a city above.");
        }
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 5 * 60 * 1000 },
    );
  };

  useGrantedGpsOnLoad(() => detect(true));

  const activeRadius = effectiveRadius(location);
  const activeCityLabel = location.mode === "all" ? "South Africa" : displayPlace(location);
  const pills = useMemo(() => cityPills([...localEvents, ...nearbyEvents]), [localEvents, nearbyEvents]);

  const selectRadius = (val: RadiusPreset | "all") => {
    setLocationNote("");
    if (val === "all") {
      applyLocation({ mode: "all" });
      return;
    }
    if (location.mode === "near") {
      applyLocation({ ...location, radiusKm: val });
      return;
    }
    if (location.mode === "city") {
      applyLocation({ mode: "city", city: location.city, radiusKm: val });
      return;
    }
    applyLocation({ mode: "city", city: initialIpLocation?.city || "Johannesburg", radiusKm: val });
  };

  const posts = feedOrder(localEvents);
  const nearbyPosts = location.mode !== "all" && posts.length < MIN_LOCAL_EVENTS ? nearbyEvents : [];
  const showNearbyDivider = nearbyPosts.length > 0;
  const stories = storyEvents([...localEvents, ...nearbyEvents]);

  const chip = (active: boolean) =>
    "inline-flex min-h-8 shrink-0 items-center gap-1 rounded-full border px-2.5 text-xs font-semibold transition-colors " +
    (active ? "border-gold bg-gold text-ink" : "border-line bg-[var(--surface)] text-paper hover:border-gold");

  const locationBar = (
    <div className="mx-auto w-full max-w-xl border-b border-line px-4 py-3" data-testid="home-location-bar">
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <button type="button" onClick={() => detect(false)} aria-pressed={location.mode === "near"} className={chip(location.mode === "near")}>
          <LocateFixed className={"size-3.5 " + (locating ? "animate-pulse" : "")} aria-hidden="true" />
          {locating ? "Locating…" : location.mode === "near" ? "Near me · " + displayPlace(location) : "Near me"}
        </button>
        {pills.map((city) => {
          const active = location.mode === "city" && placeLabel(location.city).toLowerCase() === city.toLowerCase();
          return (
            <button
              key={city}
              type="button"
              onClick={() => {
                setLocationNote("");
                applyLocation({ mode: "city", city, radiusKm: activeRadius ?? DEFAULT_RADIUS_KM });
              }}
              aria-pressed={active}
              className={chip(active)}
            >
              <MapPin className="size-3" aria-hidden="true" />
              {city}
            </button>
          );
        })}
      </div>
      <div className="mt-1.5 flex flex-wrap items-center gap-1.5" role="group" aria-label="Widen distance" data-testid="home-widen-bar">
        <span className="text-[11px] font-semibold text-muted">Events near you:</span>
        {RADIUS_OPTIONS.map((opt) => {
          const active = opt.value === "all" ? location.mode === "all" : location.mode !== "all" && activeRadius === opt.value;
          return (
            <button
              key={String(opt.value)}
              type="button"
              aria-pressed={active}
              onClick={() => selectRadius(opt.value)}
              className={
                "inline-flex min-h-7 shrink-0 items-center rounded-full border px-2 text-[11px] font-semibold transition-colors " +
                (active ? "border-gold bg-gold text-ink" : "border-line bg-[var(--surface)] text-paper hover:border-gold")
              }
            >
              {opt.label}
            </button>
          );
        })}
        {loadingGeo && <span className="text-[11px] text-muted" role="status">Updating…</span>}
      </div>
      <p className="mt-1 text-[11px] text-muted" data-testid="home-location-privacy">{LOCATION_PRIVACY_NOTE}</p>
      {locationNote && <p className="mt-1 text-xs text-muted" role="status">{locationNote}</p>}
    </div>
  );

  const storiesStrip = (
    <nav aria-label="Stories" className="border-b border-line" data-testid="home-stories-strip">
      <ul className="mx-auto flex max-w-xl gap-3 overflow-x-auto px-4 py-4">
        <UserStoriesStripItems />
        {stories.map((s, i) => (
          <li key={s.id} className="w-[4.5rem] shrink-0">
            <button type="button" onClick={() => setOpen(i)} aria-label={"View story, " + s.title} className="flex w-full flex-col items-center gap-1">
              <span className="block rounded-full bg-gold p-0.5">
                <span className="block size-14 overflow-hidden rounded-full border-2 border-[var(--bg)] bg-raised">
                  <Banner src={s.bannerImageUrl} title={s.title} className="h-full" size="thumb" />
                </span>
              </span>
              <span className="line-clamp-2 w-full text-center text-xs leading-tight text-paper">{s.title}</span>
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );

  const allShownIds = [...posts.slice(0, shown), ...nearbyPosts.slice(0, PAGE)].map((e) => e.id);
  const localLoop = !showNearbyDivider && canLoop(posts.length, true);
  const nearbyShown = showNearbyDivider ? Math.max(PAGE, shown - posts.length) : 0;
  const nearbyLoop = showNearbyDivider && canLoop(nearbyPosts.length, true);

  return (
    <EngagementProvider ids={allShownIds}>
    <section id="event-feed" aria-label="Upcoming events feed" className="bg-page text-paper">
      <h2 className="sr-only">Upcoming events</h2>
      <WelcomePlaceBanner
        topOfHome
        welcome={welcomeState.welcome}
        locating={locating}
        onUseGps={() => detect(false)}
      />
      {storiesStrip}
      <HomeCommunityPosts location={location} />
      {locationBar}

      {posts.length === 0 && !showNearbyDivider ? (
        <div className="mx-auto w-full max-w-xl space-y-3 px-4 py-8 text-center">
          <p className="text-sm text-muted">
            {location.mode !== "all"
              ? "No upcoming events within " + (activeRadius ?? DEFAULT_RADIUS_KM) + " km of " + activeCityLabel + "."
              : "New events are on the way. Check back soon."}
          </p>
          {location.mode !== "all" && (
            <div className="flex flex-wrap justify-center gap-2">
              {activeRadius !== 100 && (
                <button type="button" onClick={() => selectRadius(100)} className={chip(false)}>Widen to 100 km</button>
              )}
              <button type="button" onClick={() => selectRadius("all")} className={chip(true)}>Show All SA</button>
            </div>
          )}
        </div>
      ) : (
        <div className="mx-auto flex w-full max-w-xl flex-col">
          {posts.length > 0 &&
            infiniteItems(posts, shown, localLoop, (e) => e.id).map(({ item: e, key }, i) => (
              <FeedPost key={key} event={e} loopStart={localLoop && i === posts.length} />
            ))}

          {showNearbyDivider && (
            <>
              <div
                role="separator"
                data-testid="home-nearby-divider"
                className="mx-4 my-4 flex items-center gap-3 text-xs text-muted"
              >
                <span className="h-px flex-1 bg-line" aria-hidden="true" />
                <span className="text-center font-medium text-paper/85">
                  Nothing more in {activeCityLabel} — here&apos;s what&apos;s on in nearby cities
                </span>
                <span className="h-px flex-1 bg-line" aria-hidden="true" />
              </div>
              {infiniteItems(nearbyPosts, nearbyShown, nearbyLoop, (e) => e.id).map(({ item: e, key }, i) => (
                <FeedPost key={key} event={e} loopStart={nearbyLoop && i === nearbyPosts.length} />
              ))}
            </>
          )}

          <InfiniteSentinel
            hasMore={
              showNearbyDivider
                ? hasInfiniteMore(nearbyShown, nearbyPosts.length, nearbyLoop)
                : hasInfiniteMore(shown, posts.length, localLoop)
            }
            batch={JSON.stringify([shown, geoKey])}
            itemCount={showNearbyDivider ? nearbyPosts.length : posts.length}
            disabled={open !== null}
            onLoadMore={() =>
              setShown((n) =>
                showNearbyDivider
                  ? posts.length + nextInfiniteCount(Math.max(PAGE, n - posts.length), nearbyPosts.length, PAGE, nearbyLoop)
                  : nextInfiniteCount(n, posts.length, PAGE, localLoop),
              )
            }
            looping={showNearbyDivider ? nearbyLoop : localLoop}
            remaining={
              showNearbyDivider
                ? Math.max(0, nearbyPosts.length - nearbyShown)
                : Math.max(0, posts.length - shown)
            }
            onLoadAll={() => setShown(showNearbyDivider ? posts.length + nearbyPosts.length : posts.length)}
            fallbackLabel="Show more events"
          />
        </div>
      )}

      {open !== null && <StoryViewer stories={stories} index={open} onIndex={setOpen} onClose={() => setOpen(null)} />}
    </section>
    </EngagementProvider>
  );
}
