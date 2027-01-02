"use client";

import { InfiniteList } from "@/components/infinite-list";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowRight, Globe2, MapPin, Sparkles } from "lucide-react";
import { getToken, getUser } from "@/lib/api";
import {
  fetchMyShops,
  fetchRankedFeed,
  type ShopSummary,
  type SocialPost,
} from "@/lib/shops";
import {
  filterHiddenPosts,
  readFeedCity,
  type FeedMode,
  type FeedbackAction,
  type RankedPost,
} from "@/lib/feed-algorithm";
import {
  DEFAULT_RADIUS_KM,
  displayPlace,
  effectiveRadius,
  filterPostsByLocation,
  locationCentre,
  readPostScope,
  savePostScope,
  type ExploreLocation,
  type PostScope,
} from "@/lib/explore-interest";
import { FeedModeTabs } from "@/components/feed-mode-tabs";
import { FollowingEmptyState } from "@/components/following-empty-state";
import { prependUniquePost, subscribePostCreated } from "@/lib/profile-grid";
import { WallPostCard } from "@/components/wall-post-card";
import { PendingVideoPosts } from "@/components/video-upload-status";
import { RepostModal, ShareItemModal, type RepostTarget } from "@/components/repost-share-modals";

const HOME_POST_LIMIT = 5;

export function HomeCommunityPosts({
  loop = false,
  location = { mode: "all" },
}: {
  loop?: boolean;
  location?: ExploreLocation;
}) {
  const [posts, setPosts] = useState<RankedPost[]>([]);
  const [mode, setMode] = useState<FeedMode>("for_you");
  const [scope, setScope] = useState<PostScope>("local");
  const [followingCount, setFollowingCount] = useState(0);
  const [signedIn, setSignedIn] = useState(false);
  const [, setHiddenStack] = useState<{ post: RankedPost; index: number }[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [myShops, setMyShops] = useState<ShopSummary[]>([]);
  const [viewerCanOrg, setViewerCanOrg] = useState(false);
  const [repostTarget, setRepostTarget] = useState<RepostTarget | null>(null);
  const [sharePost, setSharePost] = useState<SocialPost | null>(null);

  useEffect(() => {
    setScope(readPostScope());
  }, []);

  const hasActiveCity = location.mode !== "all";
  const effectiveScope: PostScope = hasActiveCity ? scope : "everywhere";
  const activeRadius = effectiveRadius(location) ?? DEFAULT_RADIUS_KM;
  const activeCity = location.mode === "all" ? "" : location.city;
  const centre = useMemo(() => locationCentre(location), [location]);

  const chooseScope = (next: PostScope) => {
    setScope(next);
    savePostScope(next);
  };

  useEffect(() => {
    let live = true;
    setSignedIn(Boolean(getToken()));
    setLoaded(false);
    fetchRankedFeed({
      mode,
      role: "ALL",
      city: activeCity || readFeedCity() || undefined,
      limit: 60,
      scope: effectiveScope,
      lat: centre?.lat,
      lng: centre?.lng,
      radiusKm: hasActiveCity ? activeRadius : undefined,
    })
      .then((res) => {
        if (!live) return;
        let list = filterHiddenPosts(res.posts || []);
        // Graceful fallback if the API has not been redeployed with scope=local yet.
        if (effectiveScope === "local" && res.scope !== "local") {
          list = filterPostsByLocation(list, location);
        }
        setPosts(list);
        setFollowingCount(res.followingCount ?? 0);
        setLoaded(true);
      })
      .catch(() => {
        if (live) {
          setPosts([]);
          setLoaded(true);
        }
      });
    return () => {
      live = false;
    };
  }, [mode, effectiveScope, activeCity, activeRadius, centre, hasActiveCity, location]);

  // Instant update whenever a post is published from + Create or /posts
  useEffect(() => {
    return subscribePostCreated((created) => {
      setPosts((prev) => prependUniquePost(prev, created));
      setLoaded(true);
    });
  }, []);

  useEffect(() => {
    if (!getToken()) return;
    const u = getUser();
    const r = (u?.role || "").toLowerCase();
    setViewerCanOrg(r === "organizer" || r === "admin");
    fetchMyShops()
      .then((res) => setMyShops(res.shops || []))
      .catch(() => {});
  }, []);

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

  if (!loaded && posts.length === 0 && mode === "for_you" && effectiveScope === "everywhere") return null;
  if (loaded && mode === "for_you" && effectiveScope === "everywhere" && posts.length === 0) return null;

  return (
    <section
      id="community-posts"
      aria-labelledby="home-community-posts-heading"
      className="mx-auto w-full max-w-xl border-b border-line pb-1"
    >
      <div className="flex items-center justify-between gap-2 px-4 pb-2 pt-4">
        <div className="flex items-center gap-2">
          <Sparkles className="size-4 text-[var(--gold-text)]" aria-hidden="true" />
          <h2 id="home-community-posts-heading" className="text-sm font-bold tracking-tight text-paper">
            Community Posts
          </h2>
        </div>
        <Link
          href="/posts"
          className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--gold-text)] hover:underline"
        >
          See all
          <ArrowRight className="size-3.5" aria-hidden="true" />
        </Link>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 px-4 pb-2" data-testid="home-feed-mode-tabs">
        <FeedModeTabs mode={mode} onChange={setMode} size="sm" />
        {hasActiveCity && (
          <div
            role="group"
            aria-label="Post location scope"
            data-testid="home-posts-scope-switch"
            className="inline-flex items-center rounded-full border border-line bg-[var(--surface)] p-0.5 text-[11px] font-semibold"
          >
            <button
              type="button"
              aria-pressed={effectiveScope === "local"}
              onClick={() => chooseScope("local")}
              className={
                "inline-flex min-h-7 items-center gap-1 rounded-full px-2.5 transition-colors " +
                (effectiveScope === "local" ? "bg-gold text-ink" : "text-muted hover:text-paper")
              }
            >
              <MapPin className="size-3" aria-hidden="true" />
              Local · {activeRadius} km
            </button>
            <button
              type="button"
              aria-pressed={effectiveScope === "everywhere"}
              onClick={() => chooseScope("everywhere")}
              className={
                "inline-flex min-h-7 items-center gap-1 rounded-full px-2.5 transition-colors " +
                (effectiveScope === "everywhere" ? "bg-gold text-ink" : "text-muted hover:text-paper")
              }
            >
              <Globe2 className="size-3" aria-hidden="true" />
              Everywhere
            </button>
          </div>
        )}
      </div>

      {mode === "following" && loaded && posts.length === 0 ? (
        <div className="px-4 pt-2"><FollowingEmptyState signedIn={signedIn} followingCount={followingCount} onShowForYou={() => setMode("for_you")} /></div>
      ) : effectiveScope === "local" && loaded && posts.length === 0 ? (
        <div className="space-y-2 px-4 py-6 text-center" data-testid="home-posts-local-empty">
          <p className="text-sm text-muted">
            No posts within {activeRadius} km of {location.mode === "all" ? activeCity : displayPlace(location)} yet.
          </p>
          <button
            type="button"
            onClick={() => chooseScope("everywhere")}
            className="inline-flex min-h-9 items-center rounded-full border border-gold bg-gold px-4 text-xs font-semibold text-ink"
          >
            Show posts from Everywhere
          </button>
        </div>
      ) : (
      <>
      <div className="px-4"><PendingVideoPosts /></div>
      <div className="flex flex-col">
        <InfiniteList pageSize={HOME_POST_LIMIT} loop={loop} resetKey={mode + ":" + effectiveScope + ":" + activeCity + ":" + activeRadius}>
        {posts.map((post) => (
          <WallPostCard
            layout="feed"
            key={post.id}
            post={post}
            onPostChange={handlePostChange}
            onFeedback={handleFeedback}
            onRepost={(p) =>
              setRepostTarget({
                kind: "post",
                id: p.id,
                title: p.authorName || "@" + (p.authorHandle || "member"),
                subtitle: p.caption.slice(0, 120),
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
        roles={{
          canPostPersonal: true,
          canPostAsShop: myShops.length > 0,
          canPostAsOrganizer: viewerCanOrg,
        }}
        myShops={myShops}
        onReposted={(created) => setPosts((prev) => prependUniquePost(prev, created))}
      />

      <ShareItemModal
        open={sharePost !== null}
        onClose={() => setSharePost(null)}
        title={sharePost?.authorName || "Azantix Post"}
        text={sharePost?.caption?.slice(0, 140) || "Check out this post on Azantix"}
        url={sharePost?.authorHandle ? "/u/" + encodeURIComponent(sharePost.authorHandle) : "/posts"}
      />
    </section>
  );
}
