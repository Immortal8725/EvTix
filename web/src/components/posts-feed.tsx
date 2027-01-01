"use client";

import { InfiniteList } from "@/components/infinite-list";
import { PendingVideoPosts } from "@/components/video-upload-status";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { ImagePlus, Sparkles, Store } from "lucide-react";
import { api, getToken, getUser } from "@/lib/api";
import { WallPostCard } from "@/components/wall-post-card";
import { RepostModal, ShareItemModal, type RepostTarget } from "@/components/repost-share-modals";
import { prependUniquePost, subscribePostCreated } from "@/lib/profile-grid";
import { openPostComposer, signInHref } from "@/lib/post-composer";
import { useRouter } from "next/navigation";
import { linkedPostId } from "@/lib/post-share";
import {
  fetchMyShops,
  fetchRankedFeed,
  PREVIEW_SAMPLE_POSTS,
  PREVIEW_SAMPLE_SHOPS,
  PREVIEW_SAMPLE_WALL,
  type RoleBadge,
  type ShopSummary,
  type SocialPost,
} from "@/lib/shops";
import {
  filterHiddenPosts,
  rankLocally,
  readFeedCity,
  saveFeedCity,
  type FeedMode,
  type FeedbackAction,
  type RankedPost,
} from "@/lib/feed-algorithm";
import { FeedModeTabs } from "@/components/feed-mode-tabs";
import { FollowingEmptyState } from "@/components/following-empty-state";

const ROLE_FILTERS: { value: "ALL" | RoleBadge; label: string }[] = [
  { value: "ALL", label: "All posts" },
  { value: "ORGANIZER", label: "Organisers" },
  { value: "CATERING", label: "Catering" },
  { value: "SHOP", label: "Shops" },
  { value: "SERVICES", label: "Services" },
  { value: "MEMBER", label: "Members" },
];

const PREVIEW_POSTS_WITH_REPOST: SocialPost[] = [
  PREVIEW_SAMPLE_WALL.posts[0],
  PREVIEW_SAMPLE_WALL.posts[1],
  ...PREVIEW_SAMPLE_POSTS.map((p, idx) => ({ ...p, repostCount: idx === 0 ? 11 : idx === 1 ? 5 : 2 })),
];

export function PostsFeed() {
  const searchParams = useSearchParams();
  const isPreview = searchParams.get("preview") === "sample";
  // /posts?post=<id> (notifications and forwarded "Send to" posts) opens that post at the top.
  const linkedId = linkedPostId(searchParams.get("post"));
  const scrolledTo = useRef<string | null>(null);
  const [linkedMissing, setLinkedMissing] = useState(false);

  const [role, setRole] = useState<"ALL" | RoleBadge>("ALL");
  const [city, setCity] = useState("");
  const [posts, setPosts] = useState<RankedPost[]>(isPreview ? PREVIEW_POSTS_WITH_REPOST : []);
  const [mode, setMode] = useState<FeedMode>("for_you");
  const [followingCount, setFollowingCount] = useState(0);
  const [, setHiddenStack] = useState<{ post: RankedPost; index: number }[]>([]);
  const [loading, setLoading] = useState(!isPreview);
  const [signedIn, setSignedIn] = useState(false);
  const [myShops, setMyShops] = useState<ShopSummary[]>(isPreview ? [PREVIEW_SAMPLE_SHOPS[0]] : []);
  const [canOrganizer, setCanOrganizer] = useState(isPreview);

  // Composer

  // Repost & Share modals
  const [repostTarget, setRepostTarget] = useState<RepostTarget | null>(null);
  const [sharePost, setSharePost] = useState<SocialPost | null>(null);

  useEffect(() => {
    if (!linkedId || loading || scrolledTo.current === linkedId) return;
    if (!posts.some((p) => p.id === linkedId)) return;
    scrolledTo.current = linkedId;
    const el = document.getElementById("post-" + linkedId);
    if (!el) return;
    el.scrollIntoView({ block: "start", behavior: "smooth" });
    el.setAttribute("data-linked-post", "true");
  }, [linkedId, loading, posts]);

  // Direct links fetch the post itself, so a post the viewer may not see shows "not available" instead of silently missing.
  useEffect(() => {
    if (!linkedId || loading || isPreview) return;
    if (posts.some((p) => p.id === linkedId)) { setLinkedMissing(false); return; }
    let alive = true;
    api<{ post: RankedPost }>("/api/v1/posts/" + encodeURIComponent(linkedId))
      .then((r) => { if (alive && r?.post) { setPosts((prev) => prev.some((p) => p.id === r.post.id) ? prev : [r.post, ...prev]); setLinkedMissing(false); } })
      .catch(() => { if (alive) setLinkedMissing(true); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linkedId, loading]);

  const load = useCallback(async () => {
    if (isPreview) {
      const base = PREVIEW_POSTS_WITH_REPOST.filter((p) => role === "ALL" || p.authorRoleBadge === role);
      if (mode === "following") {
        // Sample mode: pretend the viewer follows the first two sample authors.
        const followed = new Set(PREVIEW_POSTS_WITH_REPOST.slice(0, 2).map((p) => p.authorUserId));
        setFollowingCount(followed.size);
        setPosts(
          base
            .filter((p) => followed.has(p.authorUserId))
            .map((p) => ({ ...p, rankingReason: "Following" })),
        );
      } else {
        setPosts(rankLocally(base, city.trim() || "Pretoria"));
      }
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      if (city.trim()) saveFeedCity(city);
      const res = await fetchRankedFeed({ mode, role, city: city.trim() || readFeedCity() || undefined });
      setPosts(filterHiddenPosts(res.posts || []));
      setFollowingCount(res.followingCount ?? 0);
    } catch {
      setPosts([]);
    } finally {
      setLoading(false);
    }
  }, [isPreview, role, city, mode]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (isPreview) return;
    return subscribePostCreated((created) => {
      setPosts((prev) => prependUniquePost(prev, created));
    });
  }, [isPreview]);

  useEffect(() => {
    const saved = readFeedCity();
    if (saved) setCity(saved);
  }, []);

  useEffect(() => {
    if (isPreview) return;
    const authed = !!getToken();
    const u = getUser();
    setSignedIn(authed);
    const r = (u?.role || "").toLowerCase();
    setCanOrganizer(r === "organizer" || r === "admin");
    if (authed) {
      fetchMyShops()
        .then((res) => {
          const list = res.shops || [];
          setMyShops(list);
        })
        .catch(() => setMyShops([]));
    }
  }, [isPreview]);

  const roles = {
    canPostPersonal: true,
    canPostAsShop: myShops.length > 0,
    canPostAsOrganizer: canOrganizer,
  };

  const router = useRouter();
  function openComposer() {
    if (!signedIn && !isPreview) {
      router.push(signInHref("/posts"));
      return;
    }
    openPostComposer({ intent: "write" });
  }

  // Reactions and comments are handled inside WallPostCard (optimistic update, rollback and
  // a visible error toast). This keeps the feed in sync with what the card shows.
  const handlePostChange = useCallback((postId: string, patch: Partial<SocialPost>) => {
    setPosts((prev) => prev.map((p) => (p.id === postId ? { ...p, ...patch } : p)));
  }, []);

  const handleFeedback = useCallback((post: SocialPost, action: FeedbackAction, undo: boolean) => {
    const matches = (p: SocialPost) =>
      action === "MUTE_AUTHOR" ? p.authorUserId === post.authorUserId : p.id === post.id;
    if (undo) {
      setHiddenStack((stack) => {
        const restore = stack.filter((h) => matches(h.post));
        if (restore.length > 0) {
          setPosts((prev) => {
            const next = [...prev];
            for (const r of [...restore].sort((a, b) => a.index - b.index)) {
              if (!next.some((p) => p.id === r.post.id)) next.splice(Math.min(r.index, next.length), 0, r.post);
            }
            return next;
          });
        }
        return stack.filter((h) => !matches(h.post));
      });
      return;
    }
    setPosts((prev) => {
      const removed = prev.map((p, index) => ({ post: p, index })).filter((e) => matches(e.post));
      setHiddenStack((stack) => [...stack, ...removed]);
      return prev.filter((p) => !matches(p));
    });
  }, []);

  const chip = (active: boolean) =>
    "inline-flex min-h-9 shrink-0 items-center rounded-full border px-3 text-xs font-semibold transition-colors " +
    (active ? "border-gold bg-gold text-ink" : "border-line bg-[var(--surface)] text-paper hover:border-gold");

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--gold-text)]">Azantix Community</p>
          <h1 className="font-display text-3xl text-paper">Posts &amp; Wall Feed</h1>
          <p className="mt-1 text-sm text-muted">
            Post as yourself, your Shop, or Organiser — and repost great menus, services, or events onto your Wall.
          </p>
        </div>
        <Link
          href="/shops"
          className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-line bg-[var(--surface)] px-3.5 text-sm font-semibold text-paper hover:border-gold"
        >
          <Store className="size-4 text-[var(--gold-text)]" aria-hidden="true" />
          Browse Shops
        </Link>
      </div>

      {isPreview && (
        <div className="rounded-xl border border-gold/40 bg-gold/10 px-3.5 py-2 text-xs font-semibold text-[var(--gold-text)]">
          Preview sample mode — showing clearly labelled sample posts, Post-As pills, and reposts for design review.
        </div>
      )}

      {/* Create-post trigger: opens the full-screen Azantix New post composer. */}
      <div className="flex items-center gap-2.5 rounded-2xl border border-line bg-[var(--card-bg)] p-3" data-testid="posts-composer-trigger">
        <button
          type="button"
          onClick={openComposer}
          className="flex min-h-10 min-w-0 flex-1 items-center rounded-full border border-line bg-[var(--surface)] px-4 text-left text-[15px] text-muted transition-colors hover:border-gold"
        >
          What&apos;s on your mind?
        </button>
        <button
          type="button"
          onClick={openComposer}
          aria-label="Add a photo to a new post"
          className="inline-flex size-10 shrink-0 items-center justify-center rounded-full text-emerald-500 hover:bg-[var(--surface)]"
        >
          <ImagePlus className="size-6" aria-hidden="true" />
        </button>
      </div>

      {/* For You / Following */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <FeedModeTabs mode={mode} onChange={setMode} />
        <p className="text-xs text-muted">
          {mode === "for_you"
            ? "Ranked for you: fresh, popular and near you first. Great posts can travel nationwide."
            : "Newest first, from accounts you follow."}
        </p>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-1 gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {ROLE_FILTERS.map((f) => (
            <button key={f.value} type="button" onClick={() => setRole(f.value)} className={chip(role === f.value)}>
              {f.label}
            </button>
          ))}
        </div>
        <input
          type="text"
          value={city}
          onChange={(e) => setCity(e.target.value)}
          placeholder="Your city, e.g. Pretoria"
          aria-label="Your city (boosts nearby posts)"
          className="min-h-9 w-full rounded-full border border-line bg-input px-3 text-xs text-paper placeholder:text-muted focus:border-gold focus:outline-none sm:w-44"
        />
      </div>

      {/* Feed */}
      {linkedMissing && (
        <div className="mb-3 rounded-2xl border border-line bg-card p-4 text-center text-sm text-muted" data-testid="linked-post-missing">
          This post isn&apos;t available. It may have been removed, or it isn&apos;t shared with you.
        </div>
      )}
      <PendingVideoPosts />
      {loading ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-36 animate-pulse rounded-2xl border border-line bg-[var(--surface)]" />
          ))}
        </div>
      ) : mode === "following" && posts.length === 0 ? (
        <FollowingEmptyState signedIn={signedIn || isPreview} followingCount={followingCount} onShowForYou={() => setMode("for_you")} />
      ) : posts.length === 0 ? (
        <div className="rounded-2xl border border-line bg-[var(--card-bg)] p-8 text-center">
          <Sparkles className="mx-auto size-8 text-[var(--gold-text)]" aria-hidden="true" />
          <h2 className="mt-2 text-base font-semibold text-paper">No posts yet</h2>
          <p className="mt-1 text-sm text-muted">Be the first to share a menu, service update, or event note.</p>
        </div>
      ) : (
        <>
        <div className="-mx-4 flex flex-col sm:mx-0">
          <InfiniteList loop={!linkedId} resetKey={JSON.stringify([mode, role, city, linkedId])} pageSize={8}>
            {(linkedId && posts.some((p) => p.id === linkedId)
            ? [...posts.filter((p) => p.id === linkedId), ...posts.filter((p) => p.id !== linkedId)]
            : posts
          ).map((post) => (
            <WallPostCard
              layout="feed"
              key={post.id}
              post={post}
              onPostChange={handlePostChange}
              onFeedback={handleFeedback}
              preview={isPreview}
              onRepost={(p) =>
                setRepostTarget({
                  kind: "post",
                  id: p.id,
                  title: p.caption || (p.authorName ? `Post by ${p.authorName}` : "Azantix post"),
                  subtitle: p.authorHandle ? `@${p.authorHandle}` : undefined,
                })
              }
              onShare={(p) => setSharePost(p)}
            />
          ))}
          </InfiniteList>
        </div>
        </>
      )}

      <RepostModal
        open={repostTarget !== null}
        onClose={() => setRepostTarget(null)}
        target={repostTarget}
        roles={roles}
        myShops={myShops}
        isPreview={isPreview}
        onReposted={(created) => {
          setPosts((prev) => [
            created,
            ...prev.map((p) =>
              repostTarget?.kind === "post" && p.id === repostTarget.id
                ? { ...p, repostCount: (p.repostCount ?? 0) + 1 }
                : p,
            ),
          ]);
        }}
      />

      <ShareItemModal
        open={sharePost !== null}
        onClose={() => setSharePost(null)}
        title={sharePost?.authorName || "Azantix Post"}
        text={sharePost?.caption?.slice(0, 140) || "Check out this post on Azantix"}
        url={sharePost?.authorHandle ? `/u/${encodeURIComponent(sharePost.authorHandle)}` : "/posts"}
        isPreview={isPreview}
      />
    </div>
  );
}
