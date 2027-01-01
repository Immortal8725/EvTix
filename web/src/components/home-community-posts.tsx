"use client";

import { InfiniteList } from "@/components/infinite-list";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ArrowRight, Sparkles } from "lucide-react";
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
import { FeedModeTabs } from "@/components/feed-mode-tabs";
import { FollowingEmptyState } from "@/components/following-empty-state";
import { prependUniquePost, subscribePostCreated } from "@/lib/profile-grid";
import { WallPostCard } from "@/components/wall-post-card";
import { PendingVideoPosts } from "@/components/video-upload-status";
import { RepostModal, ShareItemModal, type RepostTarget } from "@/components/repost-share-modals";

const HOME_POST_LIMIT = 5;

export function HomeCommunityPosts({ loop = false }: { loop?: boolean }) {
  const [posts, setPosts] = useState<RankedPost[]>([]);
  const [mode, setMode] = useState<FeedMode>("for_you");
  const [followingCount, setFollowingCount] = useState(0);
  const [signedIn, setSignedIn] = useState(false);
  const [, setHiddenStack] = useState<{ post: RankedPost; index: number }[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [myShops, setMyShops] = useState<ShopSummary[]>([]);
  const [viewerCanOrg, setViewerCanOrg] = useState(false);
  const [repostTarget, setRepostTarget] = useState<RepostTarget | null>(null);
  const [sharePost, setSharePost] = useState<SocialPost | null>(null);

  useEffect(() => {
    let live = true;
    setSignedIn(Boolean(getToken()));
    setLoaded(false);
    fetchRankedFeed({ mode, role: "ALL", city: readFeedCity() || undefined, limit: 60 })
      .then((res) => {
        if (live) {
          setPosts(filterHiddenPosts(res.posts || []));
          setFollowingCount(res.followingCount ?? 0);
          setLoaded(true);
        }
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
  }, [mode]);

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

  // Reactions and comments are handled inside WallPostCard (optimistic update, rollback and
  // a visible error toast). This keeps the Home list in sync with what the card shows.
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

  if (!loaded && posts.length === 0 && mode === "for_you") return null;
  if (loaded && mode === "for_you" && posts.length === 0) return null;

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

      <div className="px-4 pb-1" data-testid="home-feed-mode-tabs">
        <FeedModeTabs mode={mode} onChange={setMode} size="sm" />
      </div>

      {mode === "following" && loaded && posts.length === 0 ? (
        <div className="px-4 pt-2"><FollowingEmptyState signedIn={signedIn} followingCount={followingCount} onShowForYou={() => setMode("for_you")} /></div>
      ) : (
      <>
      <div className="px-4"><PendingVideoPosts /></div>
      <div className="flex flex-col">
        <InfiniteList pageSize={HOME_POST_LIMIT} loop={loop} resetKey={mode}>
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
