"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ArrowRight, Sparkles } from "lucide-react";
import { getToken, getUser } from "@/lib/api";
import {
  fetchMyShops,
  listSocialPosts,
  type ShopSummary,
  type SocialPost,
} from "@/lib/shops";
import { prependUniquePost, subscribePostCreated } from "@/lib/profile-grid";
import { WallPostCard } from "@/components/wall-post-card";
import { RepostModal, ShareItemModal, type RepostTarget } from "@/components/repost-share-modals";

const HOME_POST_LIMIT = 5;

export function HomeCommunityPosts() {
  const [posts, setPosts] = useState<SocialPost[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [myShops, setMyShops] = useState<ShopSummary[]>([]);
  const [viewerCanOrg, setViewerCanOrg] = useState(false);
  const [repostTarget, setRepostTarget] = useState<RepostTarget | null>(null);
  const [sharePost, setSharePost] = useState<SocialPost | null>(null);

  useEffect(() => {
    let live = true;
    listSocialPosts({ role: "ALL" })
      .then((res) => {
        if (live) {
          setPosts((res.posts || []).slice(0, HOME_POST_LIMIT));
          setLoaded(true);
        }
      })
      .catch(() => {
        if (live) setLoaded(true);
      });
    return () => {
      live = false;
    };
  }, []);

  // Instant update whenever a post is published from + Create or /posts
  useEffect(() => {
    return subscribePostCreated((created) => {
      setPosts((prev) => prependUniquePost(prev, created).slice(0, HOME_POST_LIMIT));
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

  if (!loaded || posts.length === 0) return null;

  return (
    <section
      id="community-posts"
      aria-labelledby="home-community-posts-heading"
      className="mx-auto w-full max-w-xl border-b border-line px-4 py-4"
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="size-4 text-[var(--gold-text)]" aria-hidden="true" />
          <h2 id="home-community-posts-heading" className="text-sm font-bold tracking-tight text-paper">
            Latest Community Posts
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

      <div className="space-y-3">
        {posts.map((post) => (
          <WallPostCard
            key={post.id}
            post={post}
            onPostChange={handlePostChange}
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
      </div>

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
        onReposted={(created) => setPosts((prev) => prependUniquePost(prev, created).slice(0, HOME_POST_LIMIT))}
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
