"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Calendar, EyeOff, Flame, Heart, MapPin, MoreHorizontal, UserX, MessageCircle, Repeat2, Send, Share2, SmilePlus, Star, Store, Trash2 } from "lucide-react";
import { OrganiserTierBadge } from "@/components/organiser-tier-badge";
import { backgroundOption, feelingEmoji, showsBackgroundCard } from "@/lib/post-composer";
import { getToken, getUser } from "@/lib/api";
import {
  createPostComment,
  deletePostComment,
  listPostComments,
  reactToSocialPost,
  roleBadgeMeta,
  shopTypeLabel,
  type PostReactionEmoji,
  type SocialPost,
  sendPostFeedback,
  logFeedInteraction,
  type SocialPostComment,
} from "@/lib/shops";
import {
  feedbackNeedsSignIn,
  feedbackToastMessage,
  reasonChipLabel,
  rememberHidden,
  type FeedbackAction,
  type RankedPost,
} from "@/lib/feed-algorithm";
import {
  COMMENT_MAX,
  POST_REACTIONS,
  applyReactionResponse,
  cleanComment,
  currentReaction,
  engagementErrorMessage,
  optimisticReact,
  postReactionCounts,
  reactionEmoji,
  reactionLabel,
  relativeTime,
  totalReactions,
  withCommentCount,
} from "@/lib/post-engagement";

export function WallPostCard({
  post,
  onLike,
  onReact,
  onPostChange,
  onRepost,
  onShare,
  preview = false,
  defaultTrayOpen = false,
  defaultCommentsOpen = false,
  onFeedback,
}: {
  post: SocialPost;
  /** Legacy heart handler. Reactions are handled inside the card; kept so older callers still compile. */
  onLike?: (postId: string) => void;
  /** Optional notification after a reaction is saved on the server. */
  onReact?: (postId: string, emoji: PostReactionEmoji) => void;
  /** Called whenever the card changes a post's reactions or comment count, so parent lists stay in sync. */
  onPostChange?: (postId: string, patch: Partial<SocialPost>) => void;
  onRepost?: (post: SocialPost) => void;
  onShare?: (post: SocialPost) => void;
  /** Preview/sample mode: reactions and comments stay local and never call the API. */
  preview?: boolean;
  defaultTrayOpen?: boolean;
  defaultCommentsOpen?: boolean;
  /**
   * Feed pages pass this to show the ••• menu (Not interested / Mute) on other people's posts.
   * Called after the post is hidden, and again with undo=true if the viewer taps Undo.
   */
  onFeedback?: (post: SocialPost, action: FeedbackAction, undo: boolean) => void;
}) {
  void onLike;
  const pathname = usePathname();
  const router = useRouter();
  const badge = roleBadgeMeta(post.authorRoleBadge);
  const isRepost = Boolean(post.repostedPost || post.repostedShop || post.repostedEvent);
  const authorHandle = post.authorHandle || "member";
  const authorName = post.authorName || (post.authorHandle ? "@" + post.authorHandle : "Azantix member");
  const isPreview = preview || Boolean(post.isPreviewSample);

  // Local copy so the card reacts instantly even if a parent does not track engagement state.
  const [local, setLocal] = useState<SocialPost>(post);
  useEffect(() => {
    setLocal(post);
  }, [post]);
  const localRef = useRef(local);
  localRef.current = local;

  const update = useCallback(
    (next: SocialPost) => {
      localRef.current = next;
      setLocal(next);
      onPostChange?.(next.id, {
        likedByMe: next.likedByMe,
        likeCount: next.likeCount,
        myReaction: next.myReaction ?? null,
        reactionCounts: next.reactionCounts,
        commentCount: next.commentCount,
      });
    },
    [onPostChange],
  );

  const [trayOpen, setTrayOpen] = useState(defaultTrayOpen);
  const [reactBusy, setReactBusy] = useState(false);
  const [signInPrompt, setSignInPrompt] = useState<string | null>(null);
  const [signedIn, setSignedIn] = useState(false);
  const trayRef = useRef<HTMLDivElement | null>(null);

  const [commentsOpen, setCommentsOpen] = useState(defaultCommentsOpen);
  const [comments, setComments] = useState<SocialPostComment[]>([]);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [commentsError, setCommentsError] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [commentBusy, setCommentBusy] = useState(false);

  const [menuOpen, setMenuOpen] = useState(false);
  const [viewerId, setViewerId] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const openedLogged = useRef(false);

  useEffect(() => {
    setViewerId(getUser()?.id ?? null);
  }, [menuOpen]);

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: MouseEvent | TouchEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("touchstart", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  const isOwnPost = Boolean(viewerId && viewerId === post.authorUserId);
  const showMenu = Boolean(onFeedback) && !isOwnPost;
  const reasonLabel = reasonChipLabel((post as RankedPost).rankingReason);

  function logOpen() {
    if (isPreview || openedLogged.current) return;
    openedLogged.current = true;
    logFeedInteraction({ targetType: "POST", targetId: post.id, action: "OPEN", city: post.city || undefined });
  }

  async function feedback(action: FeedbackAction) {
    setMenuOpen(false);
    if (!onFeedback) return;
    if (!isPreview && !getToken()) {
      askSignIn(feedbackNeedsSignIn(action));
      return;
    }
    rememberHidden(post, action);
    onFeedback(post, action, false);
    if (!isPreview) {
      try {
        await sendPostFeedback(post.id, action);
      } catch (err) {
        // Keep it hidden on this device; the server copy syncs next time if the request failed.
        if (err instanceof Error && /sign in/i.test(err.message)) askSignIn(feedbackNeedsSignIn(action));
      }
    }
    toast(feedbackToastMessage(action, post.authorHandle), {
      action: {
        label: "Undo",
        onClick: () => {
          rememberHidden(post, "UNDO");
          onFeedback(post, action, true);
          if (!isPreview) void sendPostFeedback(post.id, "UNDO").catch(() => {});
        },
      },
    });
  }

  useEffect(() => {
    setSignedIn(Boolean(getToken()));
  }, [commentsOpen, trayOpen]);

  useEffect(() => {
    if (!trayOpen) return;
    const onDown = (e: MouseEvent | TouchEvent) => {
      if (trayRef.current && !trayRef.current.parentElement?.contains(e.target as Node)) setTrayOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setTrayOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("touchstart", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [trayOpen]);

  const loginHref = "/login?next=" + encodeURIComponent(pathname || "/posts");

  const mine = currentReaction(local);
  const counts = postReactionCounts(local);
  const total = Math.max(local.likeCount || 0, totalReactions(counts));
  const pills = POST_REACTIONS.filter((r) => counts[r.key] > 0);
  const commentCount = local.commentCount ?? 0;

  function askSignIn(message: string) {
    setSignInPrompt(message);
    toast.error(message, {
      action: {
        label: "Sign in",
        onClick: () => {
          router.push(loginHref);
        },
      },
    });
  }

  async function react(picked: PostReactionEmoji) {
    setTrayOpen(false);
    if (reactBusy) return;
    if (!isPreview && !getToken()) {
      askSignIn("Sign in to react");
      return;
    }
    setSignInPrompt(null);
    const before = localRef.current;
    update(optimisticReact(before, picked));
    if (isPreview) return;
    setReactBusy(true);
    try {
      const res = await reactToSocialPost(before.id, picked);
      update(applyReactionResponse(localRef.current, res));
      onReact?.(before.id, picked);
    } catch (err) {
      update(before);
      const { message, signIn } = engagementErrorMessage(err, "react");
      if (signIn) askSignIn(message);
      else toast.error(message);
    } finally {
      setReactBusy(false);
    }
  }

  function quickReact() {
    // One tap: remove your current reaction, otherwise quick-like with a heart.
    void react(mine ?? "HEART");
  }

  const loadComments = useCallback(async () => {
    if (isPreview) {
      setComments([]);
      return;
    }
    setCommentsLoading(true);
    setCommentsError(null);
    try {
      const res = await listPostComments(post.id);
      setComments(res.comments || []);
      if (typeof res.commentCount === "number" && res.commentCount !== (localRef.current.commentCount ?? 0)) {
        update(withCommentCount(localRef.current, 0, res.commentCount));
      }
    } catch {
      setCommentsError("Couldn't load comments.");
    } finally {
      setCommentsLoading(false);
    }
  }, [isPreview, post.id, update]);

  useEffect(() => {
    if (commentsOpen) {
      logOpen();
      void loadComments();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [commentsOpen, loadComments]);

  async function submitComment() {
    const body = cleanComment(draft);
    if (!body || commentBusy) return;
    if (!getToken() && !isPreview) {
      askSignIn("Sign in to comment");
      return;
    }
    setCommentBusy(true);
    try {
      if (isPreview) {
        const fake: SocialPostComment = {
          id: "preview-" + Date.now(),
          postId: post.id,
          authorUserId: "preview",
          handle: "you",
          name: "You",
          body,
          createdAt: new Date().toISOString(),
          canDelete: true,
        };
        setComments((prev) => [...prev, fake]);
      } else {
        const res = await createPostComment(post.id, body);
        if (res.comment) setComments((prev) => [...prev, res.comment]);
        update(withCommentCount(localRef.current, 1, res.commentCount));
      }
      if (isPreview) update(withCommentCount(localRef.current, 1));
      setDraft("");
    } catch (err) {
      const { message, signIn } = engagementErrorMessage(err, "comment");
      if (signIn) askSignIn(message);
      else toast.error(message);
    } finally {
      setCommentBusy(false);
    }
  }

  async function removeComment(commentId: string) {
    const before = comments;
    setComments((prev) => prev.filter((c) => c.id !== commentId));
    const beforePost = localRef.current;
    update(withCommentCount(beforePost, -1));
    if (isPreview || commentId.startsWith("preview-")) return;
    try {
      const res = await deletePostComment(post.id, commentId);
      update(withCommentCount(localRef.current, 0, res.commentCount));
    } catch (err) {
      setComments(before);
      update(beforePost);
      const { message, signIn } = engagementErrorMessage(err, "delete");
      if (signIn) askSignIn(message);
      else toast.error(message);
    }
  }

  return (
    <article className="rounded-2xl border border-line bg-[var(--card-bg)] p-4">
      {isRepost && (
        <div className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold text-muted">
          <Repeat2 className="size-3.5 text-[var(--gold-text)]" aria-hidden="true" />
          <span>Reposted by @{authorHandle}</span>
        </div>
      )}

      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <Link
            href={"/u/" + encodeURIComponent(authorHandle)}
            className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full border border-gold/40 bg-[var(--surface)] text-sm font-bold text-[var(--gold-text)]"
          >
            {post.authorAvatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={post.authorAvatarUrl} alt="" className="size-full object-cover" />
            ) : (
              authorName.charAt(0).toUpperCase()
            )}
          </Link>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <Link
                href={"/u/" + encodeURIComponent(authorHandle)}
                className="truncate text-sm font-semibold text-paper hover:text-gold"
              >
                {authorName}
              </Link>
              <span
                className={
                  "inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide " +
                  (badge.tone === "gold"
                    ? "border border-gold/40 bg-gold/10 text-[var(--gold-text)]"
                    : "border border-line bg-[var(--surface)] text-muted")
                }
              >
                {badge.label}
              </span>
              {post.authorRoleBadge === "ORGANIZER" && (
                <OrganiserTierBadge tier={post.organizerTier} compact />
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
              {post.authorHandle && (
                <Link href={"/u/" + encodeURIComponent(post.authorHandle)} className="hover:text-paper">
                  @{post.authorHandle}
                </Link>
              )}
              {post.feeling && (
                <span className="inline-flex items-center gap-0.5" data-testid="post-feeling">
                  <span aria-hidden="true">{feelingEmoji(post.feeling)}</span>
                  feeling {post.feeling}
                </span>
              )}
              {post.city && (
                <span className="inline-flex items-center gap-0.5">
                  <MapPin className="size-3" aria-hidden="true" />
                  {post.city}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-start gap-1.5">
        {post.shopSlug && post.shopName && (
          <Link
            href={"/shops/" + encodeURIComponent(post.shopSlug)}
            className="inline-flex shrink-0 items-center gap-1 rounded-full border border-gold/40 bg-gold/10 px-2.5 py-1 text-[11px] font-semibold text-[var(--gold-text)] hover:bg-gold/20"
          >
            <Store className="size-3" aria-hidden="true" />
            {post.shopName}
          </Link>
        )}
        {showMenu && (
          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              aria-label={"More options for the post by @" + authorHandle}
              className="inline-flex size-8 items-center justify-center rounded-full text-muted hover:bg-[var(--surface)] hover:text-paper"
            >
              <MoreHorizontal className="size-4" aria-hidden="true" />
            </button>
            {menuOpen && (
              <div
                role="menu"
                className="absolute right-0 top-9 z-20 w-60 overflow-hidden rounded-xl border border-line py-1 shadow-xl"
                style={{ backgroundColor: "var(--card-bg)" }}
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => void feedback("NOT_INTERESTED")}
                  className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm text-paper hover:bg-[var(--surface)]"
                >
                  <EyeOff className="size-4 text-[var(--gold-text)]" aria-hidden="true" />
                  Not interested in this post
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => void feedback("MUTE_AUTHOR")}
                  className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm text-paper hover:bg-[var(--surface)]"
                >
                  <UserX className="size-4 text-[var(--gold-text)]" aria-hidden="true" />
                  Mute @{authorHandle}
                </button>
              </div>
            )}
          </div>
        )}
        </div>
      </div>

      {reasonLabel && (
        <p className="mt-2.5">
          <span className="inline-flex items-center rounded-full border border-gold/30 bg-gold/10 px-2 py-0.5 text-[10px] font-semibold text-[var(--gold-text)]">
            {reasonLabel}
          </span>
        </p>
      )}

      {showsBackgroundCard(post) ? (
        <div
          className="mt-3 flex min-h-[220px] items-center justify-center rounded-xl px-6 py-8 text-center"
          style={{
            background: backgroundOption(post.backgroundStyle)?.background,
            color: backgroundOption(post.backgroundStyle)?.color,
          }}
          data-testid="post-background-card"
        >
          <p className="whitespace-pre-line text-xl font-semibold leading-snug sm:text-2xl">{post.caption}</p>
        </div>
      ) : (
        post.caption && (
          <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-paper">{post.caption}</p>
        )
      )}

      {(post.taggedHandles?.length ?? 0) > 0 && (
        <p className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-muted" data-testid="post-tagged-people">
          <span>with</span>
          {post.taggedHandles!.map((h) => (
            <Link
              key={h}
              href={"/u/" + encodeURIComponent(h)}
              className="inline-flex items-center rounded-full border border-gold/40 bg-gold/10 px-2 py-0.5 font-semibold text-[var(--gold-text)] hover:bg-gold/20"
            >
              @{h}
            </Link>
          ))}
        </p>
      )}

      {post.videoUrl && (
        <video
          src={post.videoUrl}
          controls
          playsInline
          muted
          preload="metadata"
          aria-label={post.caption ? "Video: " + post.caption.slice(0, 80) : "Post video"}
          data-testid="post-video"
          className="mt-3 max-h-[480px] w-full rounded-xl bg-black object-contain"
        />
      )}

      {post.imageUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          onClick={logOpen}
          src={post.imageUrl}
          alt={post.caption ? post.caption.slice(0, 80) : "Post photo"}
          className="mt-3 max-h-96 w-full rounded-xl border border-line object-cover"
        />
      )}

      {/* Embedded Reposted Post */}
      {post.repostedPost && (
        <div className="mt-3 rounded-xl border border-line bg-[var(--surface)] p-3.5">
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <Link
              href={"/u/" + encodeURIComponent(post.repostedPost.authorHandle || "member")}
              className="font-semibold text-paper hover:text-gold"
            >
              {post.repostedPost.authorName || "@" + (post.repostedPost.authorHandle || "member")}
            </Link>
            {post.repostedPost.authorHandle && (
              <span className="text-muted">@{post.repostedPost.authorHandle}</span>
            )}
            <span className="rounded-full border border-gold/30 bg-gold/10 px-2 py-0.5 text-[10px] font-semibold uppercase text-[var(--gold-text)]">
              {roleBadgeMeta(post.repostedPost.authorRoleBadge).label}
            </span>
          </div>
          {post.repostedPost.caption && (
            <p className="mt-1.5 whitespace-pre-line text-xs leading-relaxed text-paper">
              {post.repostedPost.caption}
            </p>
          )}
          {post.repostedPost.imageUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={post.repostedPost.imageUrl}
              alt=""
              className="mt-2 max-h-60 w-full rounded-lg border border-line object-cover"
            />
          )}
        </div>
      )}

      {/* Embedded Reposted Shop */}
      {post.repostedShop && (
        <Link
          href={"/shops/" + encodeURIComponent(post.repostedShop.slug)}
          className="mt-3 block rounded-xl border border-line bg-[var(--surface)] p-3.5 transition-colors hover:border-gold"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <Store className="size-3.5 text-[var(--gold-text)]" aria-hidden="true" />
                <span className="truncate text-sm font-semibold text-paper">{post.repostedShop.name}</span>
                <span className="rounded-full border border-gold/30 bg-gold/10 px-2 py-0.5 text-[10px] font-semibold text-[var(--gold-text)]">
                  {shopTypeLabel(post.repostedShop.shopType)}
                </span>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-2.5 text-xs text-muted">
                {post.repostedShop.city && (
                  <span className="inline-flex items-center gap-0.5">
                    <MapPin className="size-3" aria-hidden="true" />
                    {post.repostedShop.city}
                  </span>
                )}
                {post.repostedShop.ratingCount > 0 && (
                  <span className="inline-flex items-center gap-0.5 font-semibold text-paper">
                    <Star className="size-3 fill-gold text-gold" aria-hidden="true" />
                    {post.repostedShop.ratingAvg.toFixed(1)} ({post.repostedShop.ratingCount})
                  </span>
                )}
                {post.repostedShop.urgentAvailable && (
                  <span className="inline-flex items-center gap-0.5 font-semibold text-[var(--gold-text)]">
                    <Flame className="size-3" aria-hidden="true" />
                    Urgent catering ready
                  </span>
                )}
              </div>
            </div>
            <span className="shrink-0 text-xs font-semibold text-[var(--gold-text)]">View shop →</span>
          </div>
        </Link>
      )}

      {/* Linked event chosen in the New post composer */}
      {post.linkedEvent && (
        <Link
          href={"/events/" + encodeURIComponent(post.linkedEvent.slug)}
          className="mt-3 block rounded-xl border border-line bg-[var(--surface)] p-3.5 transition-colors hover:border-gold"
          data-testid="post-linked-event"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <Calendar className="size-3.5 text-[var(--gold-text)]" aria-hidden="true" />
                <span className="truncate text-sm font-semibold text-paper">{post.linkedEvent.title}</span>
              </div>
              <p className="mt-1 text-xs text-muted">
                {[post.linkedEvent.venueName, post.linkedEvent.city].filter(Boolean).join(" · ")}
              </p>
            </div>
            <span className="shrink-0 text-xs font-semibold text-[var(--gold-text)]">View event →</span>
          </div>
        </Link>
      )}

      {/* Embedded Reposted Event */}
      {post.repostedEvent && (
        <Link
          href={"/events/" + encodeURIComponent(post.repostedEvent.slug)}
          className="mt-3 block rounded-xl border border-line bg-[var(--surface)] p-3.5 transition-colors hover:border-gold"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <Calendar className="size-3.5 text-[var(--gold-text)]" aria-hidden="true" />
                <span className="truncate text-sm font-semibold text-paper">{post.repostedEvent.title}</span>
              </div>
              <p className="mt-1 text-xs text-muted">
                {post.repostedEvent.venueName} · {post.repostedEvent.city}
              </p>
            </div>
            <span className="shrink-0 text-xs font-semibold text-[var(--gold-text)]">View event →</span>
          </div>
        </Link>
      )}

      {/* Action bar */}
      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-2.5">
        <div className="relative inline-flex items-center">
          <button
            type="button"
            onClick={quickReact}
            onContextMenu={(e) => {
              e.preventDefault();
              setTrayOpen((v) => !v);
            }}
            disabled={reactBusy}
            aria-pressed={mine !== null}
            aria-label={mine ? "Remove your " + reactionLabel(mine) + " reaction" : "Love this post"}
            className={
              "inline-flex min-h-8 items-center gap-1.5 rounded-l-full border py-1 pl-3 pr-2 text-xs font-semibold transition-colors disabled:opacity-70 " +
              (mine
                ? "border-gold bg-gold/15 text-[var(--gold-text)]"
                : "border-line bg-[var(--surface)] text-paper hover:border-gold")
            }
          >
            {mine ? (
              <span className="text-sm leading-none" aria-hidden="true">
                {reactionEmoji(mine)}
              </span>
            ) : (
              <Heart className="size-3.5" aria-hidden="true" />
            )}
            <span>{total}</span>
          </button>
          <button
            type="button"
            onClick={() => setTrayOpen((v) => !v)}
            aria-expanded={trayOpen}
            aria-haspopup="true"
            aria-label="Choose a reaction"
            className={
              "inline-flex min-h-8 items-center rounded-r-full border border-l-0 px-1.5 text-xs transition-colors " +
              (mine || trayOpen
                ? "border-gold bg-gold/15 text-[var(--gold-text)]"
                : "border-line bg-[var(--surface)] text-muted hover:border-gold")
            }
          >
            <SmilePlus className="size-3.5" aria-hidden="true" />
          </button>

          {trayOpen && (
            <div
              ref={trayRef}
              role="menu"
              aria-label="Reactions"
              className="absolute bottom-full left-0 z-30 mb-2 flex items-center gap-0.5 rounded-full border border-gold/50 bg-[var(--card-bg)] px-1.5 py-1 shadow-lg shadow-black/30"
            >
              {POST_REACTIONS.map((r) => {
                const active = mine === r.key;
                return (
                  <button
                    key={r.key}
                    type="button"
                    role="menuitemradio"
                    aria-checked={active}
                    aria-label={r.label}
                    title={r.label}
                    onClick={() => void react(r.key)}
                    className={
                      "flex size-9 items-center justify-center rounded-full text-xl leading-none transition-transform hover:scale-125 " +
                      (active ? "bg-gold/25 ring-1 ring-gold" : "hover:bg-gold/10")
                    }
                  >
                    <span aria-hidden="true">{r.emoji}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => setCommentsOpen((v) => !v)}
          aria-expanded={commentsOpen}
          aria-label={(commentsOpen ? "Hide comments" : "Show comments") + " (" + commentCount + ")"}
          className={
            "inline-flex min-h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors " +
            (commentsOpen
              ? "border-gold bg-gold/15 text-[var(--gold-text)]"
              : "border-line bg-[var(--surface)] text-paper hover:border-gold")
          }
        >
          <MessageCircle className="size-3.5" aria-hidden="true" />
          <span>{commentCount}</span>
        </button>

        {onRepost && (
          <button
            type="button"
            onClick={() => onRepost(post)}
            className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-line bg-[var(--surface)] px-3 text-xs font-semibold text-paper transition-colors hover:border-gold"
          >
            <Repeat2 className="size-3.5 text-[var(--gold-text)]" aria-hidden="true" />
            <span>Repost</span>
            {(post.repostCount ?? 0) > 0 && <span className="text-muted">{post.repostCount}</span>}
          </button>
        )}

        {onShare && (
          <button
            type="button"
            onClick={() => onShare(post)}
            className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-line bg-[var(--surface)] px-3 text-xs font-semibold text-paper transition-colors hover:border-gold"
          >
            <Share2 className="size-3.5" aria-hidden="true" />
            Share
          </button>
        )}
      </div>

      {/* Reaction count pills */}
      {pills.length > 0 && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5" aria-label="Reaction counts">
          {pills.map((r) => (
            <button
              key={r.key}
              type="button"
              onClick={() => void react(r.key)}
              aria-pressed={mine === r.key}
              aria-label={r.label + " " + counts[r.key]}
              className={
                "inline-flex min-h-6 items-center gap-1 rounded-full border px-2 text-[11px] font-semibold " +
                (mine === r.key
                  ? "border-gold bg-gold/15 text-[var(--gold-text)]"
                  : "border-line bg-[var(--surface)] text-muted hover:border-gold")
              }
            >
              <span aria-hidden="true">{r.emoji}</span>
              {counts[r.key]}
            </button>
          ))}
        </div>
      )}

      {signInPrompt && (
        <p className="mt-2 text-xs text-muted" role="status">
          {signInPrompt + ". "}
          <Link href={loginHref} className="font-semibold text-[var(--gold-text)] underline">
            Sign in
          </Link>
        </p>
      )}

      {!commentsOpen && commentCount > 0 && (
        <button
          type="button"
          onClick={() => setCommentsOpen(true)}
          className="mt-2 text-xs font-semibold text-muted hover:text-paper"
        >
          View {commentCount === 1 ? "1 comment" : "all " + commentCount + " comments"}
        </button>
      )}

      {commentsOpen && (
        <section aria-label="Comments" className="mt-3 rounded-xl border border-line bg-[var(--surface)] p-3">
          {commentsLoading ? (
            <p className="text-xs text-muted">Loading comments…</p>
          ) : commentsError ? (
            <p className="text-xs text-muted">
              {commentsError + " "}
              <button type="button" onClick={() => void loadComments()} className="font-semibold text-[var(--gold-text)] underline">
                Try again
              </button>
            </p>
          ) : comments.length === 0 ? (
            <p className="text-xs text-muted">No comments yet. Be the first to comment.</p>
          ) : (
            <ul className="space-y-3">
              {comments.map((c) => {
                const cHandle = c.handle || "member";
                const cName = c.name || "@" + cHandle;
                return (
                  <li key={c.id} className="flex items-start gap-2.5">
                    <Link
                      href={"/u/" + encodeURIComponent(cHandle)}
                      className="flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-full border border-gold/40 bg-[var(--card-bg)] text-xs font-bold text-[var(--gold-text)]"
                    >
                      {c.avatarUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={c.avatarUrl} alt="" className="size-full object-cover" />
                      ) : (
                        cName.charAt(0).toUpperCase()
                      )}
                    </Link>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline gap-x-1.5 text-xs">
                        <Link href={"/u/" + encodeURIComponent(cHandle)} className="font-semibold text-paper hover:text-gold">
                          {cName}
                        </Link>
                        {c.handle && <span className="text-muted">@{c.handle}</span>}
                        <span className="text-muted">· {relativeTime(c.createdAt)}</span>
                      </div>
                      <p className="mt-0.5 whitespace-pre-line break-words text-sm leading-relaxed text-paper">{c.body}</p>
                    </div>
                    {c.canDelete && (
                      <button
                        type="button"
                        onClick={() => void removeComment(c.id)}
                        aria-label="Delete comment"
                        title="Delete comment"
                        className="flex size-7 shrink-0 items-center justify-center rounded-full text-muted hover:bg-gold/10 hover:text-[var(--gold-text)]"
                      >
                        <Trash2 className="size-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}

          {signedIn ? (
            <form
              className="mt-3 flex items-center gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                void submitComment();
              }}
            >
              <input
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value.slice(0, COMMENT_MAX))}
                maxLength={COMMENT_MAX}
                placeholder="Add a comment…"
                aria-label="Add a comment"
                enterKeyHint="send"
                className="min-h-9 min-w-0 flex-1 rounded-full border border-line bg-[var(--card-bg)] px-3.5 text-sm text-paper placeholder:text-muted focus:border-gold focus:outline-none"
              />
              <button
                type="submit"
                disabled={commentBusy || !draft.trim()}
                className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-full bg-action px-3.5 text-xs font-bold text-action-fg hover:bg-action-hover disabled:opacity-50"
              >
                <Send className="size-3.5" aria-hidden="true" />
                Send
              </button>
            </form>
          ) : (
            <p className="mt-3 text-xs text-muted">
              <Link href={loginHref} className="font-semibold text-[var(--gold-text)] underline">
                Sign in to comment
              </Link>
            </p>
          )}
        </section>
      )}
    </article>
  );
}
