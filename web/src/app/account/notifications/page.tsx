"use client";

import { AutoHideHeader } from "@/components/auto-hide-header";
import { InfiniteList } from "@/components/infinite-list";
import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AtSign, Bell, CalendarCheck, Heart, MessageCircle, UserPlus } from "lucide-react";
import { api, getToken, when } from "@/lib/api";
import { DIGEST_TEMPLATE } from "@/lib/nearby-alerts";
import { DigestCard } from "@/components/nearby-digest";
import { PushAlertsCard } from "@/components/push-alerts-card";
import { FollowActionButton, SocialAvatar } from "@/components/social-ui";
import {
  fetchSocialNotifications,
  type CommentNotification,
  type MentionNotification,
  type ReactionNotification,
} from "@/lib/social-phases";
import {
  acceptFollowRequest,
  declineFollowRequest,
  fetchFollowNotifications,
  fetchFollowRequests,
  type FollowNotificationItem,
  type FollowRequestItem,
} from "@/lib/social";
import { isWithin24Hours, reactionEmojiChar } from "@/lib/social-suite";

type Row = {
  id: string;
  template?: string;
  body?: string;
  sentAt?: string;
  channel?: string;
  link?: string | null;
  readAt?: string | null;
};

/**
 * Engagement notifications stored by the server (likes, Going, comments, Story reactions and replies).
 * Post reactions and comments on your own posts are already listed from the social activity feed,
 * so their stored copies are hidden here to avoid showing them twice.
 */
const HIDDEN_STORED_TEMPLATES = new Set(["engage_post_reaction", "engage_post_comment"]);

function isEngagementNotification(template?: string) {
  return !!template && template.startsWith("engage_");
}

/** Only same-site paths are followed. */
function safeNotificationLink(link?: string | null): string | null {
  if (!link || !link.startsWith("/") || link.startsWith("//")) return null;
  return link;
}

function engagementLabel(template?: string): { label: string; icon: "heart" | "comment" | "going" } {
  switch (template) {
    case "engage_event_like":
      return { label: "View event", icon: "heart" };
    case "engage_event_going":
      return { label: "View event", icon: "going" };
    case "engage_event_comment":
    case "engage_event_thread_comment":
      return { label: "View event", icon: "comment" };
    case "engage_story_reaction":
      return { label: "View story", icon: "heart" };
    case "engage_story_reply":
      return { label: "View story", icon: "comment" };
    case "engage_post_thread_comment":
      return { label: "View post", icon: "comment" };
    default:
      return { label: "Open", icon: "comment" };
  }
}

type ActivityItem =
  | { kind: "request"; key: string; at?: string; item: FollowRequestItem }
  | { kind: "reaction"; key: string; at?: string; item: ReactionNotification }
  | { kind: "comment"; key: string; at?: string; item: CommentNotification }
  | { kind: "mention"; key: string; at?: string; item: MentionNotification }
  | { kind: "follower"; key: string; at?: string; item: FollowNotificationItem }
  | { kind: "alert"; key: string; at?: string; item: Row };

const PREVIEW_REQUESTS: FollowRequestItem[] = [
  {
    userId: "req-1",
    handle: "gorret_muunyo",
    displayName: "Gorret Muunyo",
    isPrivate: false,
    followStatus: "NONE",
    createdAt: new Date(Date.now() - 21 * 60 * 60 * 1000).toISOString(),
  },
  {
    userId: "req-2",
    handle: "merry_berry",
    displayName: "Merry Berry",
    isPrivate: false,
    followStatus: "NONE",
    createdAt: new Date(Date.now() - 10 * 60 * 60 * 1000).toISOString(),
  },
];

const PREVIEW_REACTIONS: ReactionNotification[] = [
  {
    postId: "p-1",
    emoji: "FIRE",
    postSnippet: "Pretoria rooftop line-up drops tonight!",
    actorHandle: "ditheto_m",
    actorName: "Ditheto Ghaven Masete",
    createdAt: new Date(Date.now() - 32 * 60 * 1000).toISOString(),
  },
];

const PREVIEW_COMMENTS: CommentNotification[] = [
  {
    id: "c-1",
    postId: "p-1",
    commentSnippet: "Locked in — bringing the whole squad!",
    postSnippet: "Pretoria rooftop line-up drops tonight!",
    actorHandle: "zane_phaleng",
    actorName: "Zane Phaleng",
    createdAt: new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString(),
  },
];

const PREVIEW_FOLLOWERS: FollowNotificationItem[] = [
  {
    userId: "f-1",
    handle: "godi_zee",
    displayName: "Godi Zee",
    isPrivate: false,
    followStatus: "NONE",
    isFriend: false,
    createdAt: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString(),
  },
];

function AvatarBadge({ kind, emoji }: { kind: "request" | "reaction" | "comment" | "mention" | "follower"; emoji?: string }) {
  if (kind === "reaction") {
    return (
      <span className="absolute -bottom-0.5 -right-0.5 flex size-5 items-center justify-center rounded-full border-2 border-page bg-rose-500 text-[10px] text-white shadow">
        {emoji ? reactionEmojiChar(emoji) : <Heart className="size-2.5 fill-current" aria-hidden="true" />}
      </span>
    );
  }
  if (kind === "comment") {
    return (
      <span className="absolute -bottom-0.5 -right-0.5 flex size-5 items-center justify-center rounded-full border-2 border-page bg-sky-500 text-white shadow">
        <MessageCircle className="size-2.5 fill-current" aria-hidden="true" />
      </span>
    );
  }
  if (kind === "mention") {
    return (
      <span className="absolute -bottom-0.5 -right-0.5 flex size-5 items-center justify-center rounded-full border-2 border-page bg-action text-action-fg shadow">
        <AtSign className="size-2.5 stroke-[2.8]" aria-hidden="true" />
      </span>
    );
  }
  return (
    <span className="absolute -bottom-0.5 -right-0.5 flex size-5 items-center justify-center rounded-full border-2 border-page bg-action text-action-fg shadow">
      <UserPlus className="size-2.5 stroke-[2.6]" aria-hidden="true" />
    </span>
  );
}

/** Notifications as an Azantix identity activity list: grouped New / Earlier with avatar badges and inline follow actions. */
function NotificationsInner() {
  const searchParams = useSearchParams();
  const isPreview = searchParams.get("preview") === "sample";

  const [rows, setRows] = useState<Row[] | null>(isPreview ? [] : null);
  const [requests, setRequests] = useState<FollowRequestItem[] | null>(isPreview ? PREVIEW_REQUESTS : null);
  const [followers, setFollowers] = useState<FollowNotificationItem[] | null>(isPreview ? PREVIEW_FOLLOWERS : null);
  const [mentions, setMentions] = useState<MentionNotification[]>([]);
  const [reactions, setReactions] = useState<ReactionNotification[]>(isPreview ? PREVIEW_REACTIONS : []);
  const [comments, setComments] = useState<CommentNotification[]>(isPreview ? PREVIEW_COMMENTS : []);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [authed, setAuthed] = useState<boolean | null>(isPreview ? true : null);

  useEffect(() => {
    if (isPreview) return;
    const signedIn = !!getToken();
    setAuthed(signedIn);
    if (!signedIn) return;
    api<{ notifications: Row[]; unreadCount?: number }>("/api/v1/notifications/my")
      .then((r) => {
        setRows(
          (r.notifications || []).filter(
            (n) => n.channel === "inapp" && n.body && !HIDDEN_STORED_TEMPLATES.has(n.template || ""),
          ),
        );
        const unread = Number(r.unreadCount) || 0;
        setUnreadCount(unread);
        // Opening the feed marks everything as read, so the unread count clears on the next visit.
        if (unread > 0) {
          api("/api/v1/notifications/read", { method: "POST" }).catch(() => undefined);
        }
      })
      .catch(() => setRows([]));
    fetchFollowRequests()
      .then((r) => setRequests(r.requests || []))
      .catch(() => setRequests([]));
    fetchFollowNotifications()
      .then((r) => setFollowers(r.followers || []))
      .catch(() => setFollowers([]));
    fetchSocialNotifications()
      .then((r) => {
        setMentions(r.mentions || []);
        setReactions(r.reactions || []);
        setComments(r.comments || []);
      })
      .catch(() => {
        setMentions([]);
        setReactions([]);
        setComments([]);
      });
  }, [isPreview]);

  async function handleAccept(item: FollowRequestItem) {
    if (isPreview) {
      setRequests((prev) => (prev || []).filter((r) => r.userId !== item.userId));
      return;
    }
    setBusyId(item.userId);
    try {
      const res = await acceptFollowRequest(item.userId);
      setRequests((prev) => (prev || []).filter((r) => r.userId !== item.userId));
      setFollowers((prev) => [
        {
          userId: item.userId,
          handle: item.handle,
          displayName: item.displayName,
          avatarUrl: item.avatarUrl,
          isPrivate: item.isPrivate,
          followStatus: item.followStatus,
          isFriend: res.isFriend,
          createdAt: new Date().toISOString(),
        },
        ...(prev || []),
      ]);
    } finally {
      setBusyId(null);
    }
  }

  async function handleDecline(item: FollowRequestItem) {
    if (isPreview) {
      setRequests((prev) => (prev || []).filter((r) => r.userId !== item.userId));
      return;
    }
    setBusyId(item.userId);
    try {
      await declineFollowRequest(item.userId);
      setRequests((prev) => (prev || []).filter((r) => r.userId !== item.userId));
    } finally {
      setBusyId(null);
    }
  }

  const allItems: ActivityItem[] = [
    ...(requests || []).map((item): ActivityItem => ({ kind: "request", key: "req-" + item.userId, at: item.createdAt, item })),
    ...reactions.map((item, i): ActivityItem => ({ kind: "reaction", key: "rx-" + item.postId + "-" + item.actorHandle + "-" + i, at: item.createdAt, item })),
    ...comments.map((item): ActivityItem => ({ kind: "comment", key: "cm-" + item.id, at: item.createdAt, item })),
    ...mentions.map((item): ActivityItem => ({ kind: "mention", key: "mn-" + item.id, at: item.createdAt, item })),
    ...(followers || []).map((item): ActivityItem => ({ kind: "follower", key: "fl-" + item.userId, at: item.createdAt, item })),
    ...(rows || []).map((item): ActivityItem => ({ kind: "alert", key: "al-" + item.id, at: item.sentAt, item })),
  ].sort((a, b) => new Date(b.at || 0).getTime() - new Date(a.at || 0).getTime());

  const newItems = allItems.filter((it) => it.kind === "request" || isWithin24Hours(it.at));
  const earlierItems = allItems.filter((it) => it.kind !== "request" && !isWithin24Hours(it.at));

  const loading = authed && rows === null && requests === null && followers === null;

  function renderItem(entry: ActivityItem) {
    if (entry.kind === "request") {
      const r = entry.item;
      return (
        <li key={entry.key} className="flex items-start gap-3 px-4 py-3.5">
          <Link href={"/u/" + encodeURIComponent(r.handle)} className="relative shrink-0">
            <SocialAvatar name={r.displayName} src={r.avatarUrl} size="md" />
            <AvatarBadge kind="request" />
          </Link>
          <div className="min-w-0 flex-1">
            <p className="text-sm leading-snug text-paper">
              <Link href={"/u/" + encodeURIComponent(r.handle)} className="font-bold hover:text-[var(--gold-text)]">
                {r.displayName}
              </Link>{" "}
              sent you a follow request.
            </p>
            {r.createdAt && <p className="mt-0.5 text-xs text-muted">{when(r.createdAt)}</p>}
            <div className="mt-2.5 flex items-center gap-2">
              <button
                type="button"
                disabled={busyId === r.userId}
                onClick={() => handleAccept(r)}
                className="inline-flex min-h-9 flex-1 items-center justify-center rounded-xl bg-action px-4 text-xs font-semibold text-action-fg hover:bg-action-hover disabled:opacity-60"
              >
                Confirm
              </button>
              <button
                type="button"
                disabled={busyId === r.userId}
                onClick={() => handleDecline(r)}
                className="inline-flex min-h-9 flex-1 items-center justify-center rounded-xl border border-line bg-[var(--surface)] px-4 text-xs font-semibold text-paper hover:border-gold disabled:opacity-60"
              >
                Delete
              </button>
            </div>
          </div>
        </li>
      );
    }

    if (entry.kind === "reaction") {
      const rx = entry.item;
      return (
        <li key={entry.key} className="flex items-start gap-3 px-4 py-3">
          <Link href={"/u/" + encodeURIComponent(rx.actorHandle)} className="relative shrink-0">
            <SocialAvatar name={rx.actorName} src={rx.actorAvatar} size="md" />
            <AvatarBadge kind="reaction" emoji={rx.emoji} />
          </Link>
          <div className="min-w-0 flex-1 pt-0.5">
            <p className="text-sm leading-snug text-paper">
              <Link href={"/u/" + encodeURIComponent(rx.actorHandle)} className="font-bold hover:text-[var(--gold-text)]">
                {rx.actorName}
              </Link>{" "}
              reacted {reactionEmojiChar(rx.emoji)} to your post
              {rx.postSnippet ? <span className="text-muted">: &ldquo;{rx.postSnippet}&rdquo;</span> : "."}
            </p>
            <div className="mt-1 flex items-center gap-3 text-xs text-muted">
              <span>{when(rx.createdAt)}</span>
              <Link href={"/posts?post=" + encodeURIComponent(rx.postId)} className="font-semibold text-[var(--gold-text)] hover:underline">
                View post
              </Link>
            </div>
          </div>
        </li>
      );
    }

    if (entry.kind === "comment") {
      const c = entry.item;
      return (
        <li key={entry.key} className="flex items-start gap-3 px-4 py-3">
          <Link href={"/u/" + encodeURIComponent(c.actorHandle)} className="relative shrink-0">
            <SocialAvatar name={c.actorName} src={c.actorAvatar} size="md" />
            <AvatarBadge kind="comment" />
          </Link>
          <div className="min-w-0 flex-1 pt-0.5">
            <p className="text-sm leading-snug text-paper">
              <Link href={"/u/" + encodeURIComponent(c.actorHandle)} className="font-bold hover:text-[var(--gold-text)]">
                {c.actorName}
              </Link>{" "}
              commented on your post: <span className="text-paper/90">&ldquo;{c.commentSnippet}&rdquo;</span>
            </p>
            <div className="mt-1 flex items-center gap-3 text-xs text-muted">
              <span>{when(c.createdAt)}</span>
              <Link href={"/posts?post=" + encodeURIComponent(c.postId)} className="font-semibold text-[var(--gold-text)] hover:underline">
                Reply
              </Link>
            </div>
          </div>
        </li>
      );
    }

    if (entry.kind === "mention") {
      const m = entry.item;
      const href =
        m.sourceType === "COMMUNITY_POST"
          ? "/communities"
          : m.sourceType === "DM"
            ? "/messages/" + m.sourceId
            : "/u/" + encodeURIComponent(m.authorHandle);
      return (
        <li key={entry.key} className="flex items-start gap-3 px-4 py-3">
          <Link href={"/u/" + encodeURIComponent(m.authorHandle)} className="relative shrink-0">
            <SocialAvatar name={m.authorName} src={m.authorAvatar} size="md" />
            <AvatarBadge kind="mention" />
          </Link>
          <div className="min-w-0 flex-1 pt-0.5">
            <p className="text-sm leading-snug text-paper">
              <Link href={"/u/" + encodeURIComponent(m.authorHandle)} className="font-bold hover:text-[var(--gold-text)]">
                {m.authorName}
              </Link>{" "}
              mentioned you in a {m.sourceType.toLowerCase().replace("_", " ")}.
            </p>
            <div className="mt-1 flex items-center gap-3 text-xs text-muted">
              <span>{when(m.createdAt)}</span>
              <Link href={href} className="font-semibold text-[var(--gold-text)] hover:underline">
                Open
              </Link>
            </div>
          </div>
        </li>
      );
    }

    if (entry.kind === "follower") {
      const f = entry.item;
      return (
        <li key={entry.key} className="flex items-center justify-between gap-3 px-4 py-3">
          <Link href={"/u/" + encodeURIComponent(f.handle)} className="flex min-w-0 items-center gap-3">
            <span className="relative shrink-0">
              <SocialAvatar name={f.displayName} src={f.avatarUrl} size="md" />
              <AvatarBadge kind="follower" />
            </span>
            <div className="min-w-0">
              <p className="text-sm leading-snug text-paper">
                <span className="font-bold">{f.displayName}</span> started following you.
              </p>
              {f.createdAt && <p className="mt-0.5 text-xs text-muted">{when(f.createdAt)}</p>}
            </div>
          </Link>
          <FollowActionButton
            handle={f.handle}
            status={f.followStatus}
            followsYou
            isFriend={f.isFriend}
            compact
            returnPath="/account/notifications"
          />
        </li>
      );
    }

    const n = entry.item;
    if (n.template === DIGEST_TEMPLATE) {
      return <DigestCard key={entry.key} body={n.body || ""} sentAt={n.sentAt} />;
    }
    if (isEngagementNotification(n.template)) {
      const meta = engagementLabel(n.template);
      const href = safeNotificationLink(n.link);
      const unread = !n.readAt;
      const Icon = meta.icon === "heart" ? Heart : meta.icon === "going" ? CalendarCheck : MessageCircle;
      const tone =
        meta.icon === "comment"
          ? "bg-action/20 text-paper"
          : "bg-gold/20 text-[var(--gold-text)]";
      const content = (
        <>
          <span className={"flex size-11 shrink-0 items-center justify-center rounded-full " + tone} aria-hidden="true">
            <Icon className={"size-5" + (meta.icon === "heart" ? " fill-current" : "")} />
          </span>
          <div className="min-w-0 flex-1 pt-0.5">
            <p className="whitespace-pre-line text-paper">{n.body}</p>
            <div className="mt-1 flex items-center gap-3 text-xs text-muted">
              {n.sentAt && <span>{when(n.sentAt)}</span>}
              {href && <span className="font-semibold text-[var(--gold-text)]">{meta.label}</span>}
            </div>
          </div>
          {unread && <span className="mt-2 size-2.5 shrink-0 rounded-full bg-action" aria-label="Unread" />}
        </>
      );
      return (
        <li key={entry.key} className="text-sm">
          {href ? (
            <Link href={href} className="flex items-start gap-3 px-4 py-3 hover:bg-input/60">
              {content}
            </Link>
          ) : (
            <div className="flex items-start gap-3 px-4 py-3">{content}</div>
          )}
        </li>
      );
    }
    return (
      <li key={entry.key} className="flex items-start gap-3 px-4 py-3 text-sm">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-gold/20 text-[var(--gold-text)]" aria-hidden="true">
          <Bell className="size-5" />
        </span>
        <div className="min-w-0 flex-1 pt-0.5">
          <p className="whitespace-pre-line text-paper">{n.body}</p>
          {n.sentAt && <p className="mt-0.5 text-xs text-muted">{when(n.sentAt)}</p>}
        </div>
      </li>
    );
  }

  return (
    <div className="mx-auto max-w-lg pb-24">
      <AutoHideHeader className="sticky top-0 z-20 flex items-center justify-between border-b border-line bg-page/95 px-4 py-3 backdrop-blur">
        <h1 className="flex items-center gap-2 font-display text-2xl tracking-tight text-paper">
          Notifications
          {unreadCount > 0 && (
            <span
              className="inline-flex min-w-6 items-center justify-center rounded-full bg-action px-2 py-0.5 text-xs font-bold text-action-fg"
              aria-label={unreadCount + " unread"}
            >
              {unreadCount > 99 ? "99+" : unreadCount}
            </span>
          )}
        </h1>
        <Link
          href="/account/alerts"
          className="rounded-full border border-line bg-[var(--surface)] px-3 py-1 text-xs font-semibold text-paper hover:border-gold hover:text-[var(--gold-text)]"
        >
          Alert settings
        </Link>
      </AutoHideHeader>

      {isPreview && (
        <div className="mx-4 mt-3 rounded-xl border border-gold/40 bg-gold/10 px-3 py-1.5 text-xs font-semibold text-[var(--gold-text)]">
          Preview sample — Azantix Notifications with reaction, comment &amp; follow-request rows
        </div>
      )}

      <PushAlertsCard compact />

      {authed === false ? (
        <div className="px-6 py-14 text-center">
          <span className="mx-auto flex size-14 items-center justify-center rounded-full border border-line bg-[var(--surface)] text-[var(--gold-text)]" aria-hidden="true">
            <Bell className="size-6" />
          </span>
          <p className="mt-3 text-base font-semibold text-paper">Sign in to see your activity</p>
          <p className="mt-1 text-sm text-muted">Reactions, comments, follow requests, and nearby event updates show up here.</p>
          <Link
            href="/login?next=/account/notifications"
            className="mt-4 inline-flex min-h-10 items-center rounded-xl bg-action px-5 text-sm font-semibold text-action-fg hover:bg-action-hover"
          >
            Sign in
          </Link>
        </div>
      ) : loading ? (
        <p className="px-4 py-8 text-sm text-muted">Loading activity…</p>
      ) : allItems.length === 0 ? (
        <div className="px-6 py-14 text-center">
          <span className="mx-auto flex size-16 items-center justify-center rounded-full border border-line bg-[var(--surface)] text-[var(--gold-text)]" aria-hidden="true">
            <Bell className="size-7" />
          </span>
          <p className="mt-3 font-semibold text-paper">Nothing yet</p>
          <p className="mt-1 text-sm text-muted">
            When people react or comment on your posts, follow you, or events pop up nearby, they appear here.
          </p>
        </div>
      ) : (
        <div className="space-y-4 pt-2">
          {newItems.length > 0 && (
            <section aria-label="New notifications">
              <h2 className="px-4 pb-1 pt-2 text-sm font-bold text-paper">New</h2>
              <ul className="divide-y divide-line/60"><InfiniteList as="li">
                {newItems.map(renderItem)}
              </InfiniteList></ul>
            </section>
          )}

          {earlierItems.length > 0 && (
            <section aria-label="Earlier notifications">
              <h2 className="px-4 pb-1 pt-2 text-sm font-bold text-paper">Earlier</h2>
              <ul className="divide-y divide-line/60"><InfiniteList as="li">
                {earlierItems.map(renderItem)}
              </InfiniteList></ul>
            </section>
          )}
        </div>
      )}
    </div>
  );
}

export default function NotificationsPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-lg px-4 py-8 text-sm text-muted">Loading notifications…</div>}>
      <NotificationsInner />
    </Suspense>
  );
}
