"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Heart, MapPin, Send, Sparkles, Store } from "lucide-react";
import { getToken } from "@/lib/api";
import { OrganiserTierBadge } from "@/components/organiser-tier-badge";
import {
  createSocialPost,
  fetchMyShops,
  listSocialPosts,
  PREVIEW_SAMPLE_POSTS,
  roleBadgeMeta,
  togglePostLike,
  type RoleBadge,
  type ShopSummary,
  type SocialPost,
} from "@/lib/shops";

const ROLE_FILTERS: { value: "ALL" | RoleBadge; label: string }[] = [
  { value: "ALL", label: "All posts" },
  { value: "ORGANIZER", label: "Organisers" },
  { value: "CATERING", label: "Catering" },
  { value: "SHOP", label: "Shops" },
  { value: "SERVICES", label: "Services" },
  { value: "MEMBER", label: "Members" },
];

export function PostsFeed() {
  const searchParams = useSearchParams();
  const isPreview = searchParams.get("preview") === "sample";

  const [role, setRole] = useState<"ALL" | RoleBadge>("ALL");
  const [city, setCity] = useState("");
  const [posts, setPosts] = useState<SocialPost[]>(isPreview ? PREVIEW_SAMPLE_POSTS : []);
  const [loading, setLoading] = useState(!isPreview);
  const [signedIn, setSignedIn] = useState(false);
  const [myShops, setMyShops] = useState<ShopSummary[]>([]);

  // Composer
  const [caption, setCaption] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [postCity, setPostCity] = useState("");
  const [selectedShopId, setSelectedShopId] = useState("");
  const [posting, setPosting] = useState(false);
  const [composerMsg, setComposerMsg] = useState("");

  const load = useCallback(async () => {
    if (isPreview) {
      const c = city.trim().toLowerCase();
      setPosts(
        PREVIEW_SAMPLE_POSTS.filter((p) => {
          if (role !== "ALL" && p.authorRoleBadge !== role) return false;
          if (c && !p.city.toLowerCase().includes(c)) return false;
          return true;
        }),
      );
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await listSocialPosts({ role, city });
      setPosts(res.posts || []);
    } catch {
      setPosts([]);
    } finally {
      setLoading(false);
    }
  }, [isPreview, role, city]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const authed = !!getToken();
    setSignedIn(authed);
    if (authed && !isPreview) {
      fetchMyShops()
        .then((r) => setMyShops(r.shops || []))
        .catch(() => setMyShops([]));
    }
  }, [isPreview]);

  async function publish(e: React.FormEvent) {
    e.preventDefault();
    if (isPreview) return;
    setPosting(true);
    setComposerMsg("");
    try {
      const created = await createSocialPost({
        shopId: selectedShopId || null,
        caption,
        imageUrl: imageUrl || null,
        city: postCity,
      });
      setPosts((prev) => [created, ...prev]);
      setCaption("");
      setImageUrl("");
      setComposerMsg("Post published!");
    } catch (err) {
      setComposerMsg(err instanceof Error ? err.message : "Could not publish post.");
    } finally {
      setPosting(false);
    }
  }

  async function handleLike(postId: string) {
    if (isPreview) {
      setPosts((prev) =>
        prev.map((p) =>
          p.id === postId
            ? { ...p, likedByMe: !p.likedByMe, likeCount: p.likedByMe ? Math.max(0, p.likeCount - 1) : p.likeCount + 1 }
            : p,
        ),
      );
      return;
    }
    try {
      const res = await togglePostLike(postId);
      setPosts((prev) => prev.map((p) => (p.id === postId ? { ...p, likedByMe: res.liked, likeCount: res.likeCount } : p)));
    } catch {
      /* ignore unauthenticated */
    }
  }

  const chip = (active: boolean) =>
    "inline-flex min-h-9 shrink-0 items-center rounded-full border px-3 text-xs font-semibold transition-colors " +
    (active ? "border-gold bg-gold text-ink" : "border-line bg-[var(--surface)] text-paper hover:border-gold");

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--gold-text)]">Azantix Community</p>
          <h1 className="font-display text-3xl text-paper">Posts</h1>
          <p className="mt-1 text-sm text-muted">
            Updates, food menus, service showcases, and event news from members, shops, caterers, and organisers.
          </p>
        </div>
        <Link
          href="/shops"
          className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-line bg-[var(--surface)] px-3.5 text-sm font-semibold text-paper hover:border-gold"
        >
          <Store className="size-4 text-[var(--gold-text)]" aria-hidden="true" />
          Browse Shops &amp; Catering
        </Link>
      </div>

      {isPreview && (
        <div className="rounded-xl border border-gold/40 bg-gold/10 px-3.5 py-2 text-xs font-semibold text-[var(--gold-text)]">
          Preview sample mode — showing clearly labelled sample posts across Member, Shop, Catering, Service, and Organiser roles.
        </div>
      )}

      {/* Composer */}
      {signedIn ? (
        <form onSubmit={publish} className="space-y-3 rounded-2xl border border-line bg-card p-4">
          <textarea
            rows={3}
            required
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            placeholder="Share a menu photo, weekend special, service update, or event note…"
            className="w-full rounded-xl border border-line bg-input p-3 text-sm text-paper placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-gold"
          />
          <div className="grid gap-2 sm:grid-cols-3">
            <input
              type="url"
              value={imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
              placeholder="Photo URL (optional)"
              className="rounded-xl border border-line bg-input px-3 py-2 text-xs text-paper placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-gold"
            />
            <input
              type="text"
              value={postCity}
              onChange={(e) => setPostCity(e.target.value)}
              placeholder="City (e.g. Pretoria)"
              className="rounded-xl border border-line bg-input px-3 py-2 text-xs text-paper placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-gold"
            />
            {myShops.length > 0 ? (
              <select
                value={selectedShopId}
                onChange={(e) => setSelectedShopId(e.target.value)}
                className="rounded-xl border border-line bg-input px-3 py-2 text-xs text-paper focus:outline-none focus:ring-2 focus:ring-gold"
              >
                <option value="">Post as myself</option>
                {myShops.map((s) => (
                  <option key={s.id} value={s.id}>
                    Link shop: {s.name}
                  </option>
                ))}
              </select>
            ) : (
              <Link
                href="/shops/manage"
                className="inline-flex items-center justify-center rounded-xl border border-dashed border-line px-3 py-2 text-xs font-semibold text-muted hover:border-gold hover:text-paper"
              >
                + Link a Shop
              </Link>
            )}
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-muted">Your role badge is highlighted automatically.</span>
            <button
              type="submit"
              disabled={posting}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-gold px-4 text-xs font-semibold text-ink hover:bg-gold-hover disabled:opacity-60"
            >
              <Send className="size-3.5" aria-hidden="true" />
              {posting ? "Posting…" : "Post"}
            </button>
          </div>
          {composerMsg && <p className="text-xs font-semibold text-[var(--gold-text)]">{composerMsg}</p>}
        </form>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-card p-4">
          <p className="text-sm text-muted">Sign in to post updates, food menus, or service specials with your role highlight.</p>
          <Link
            href="/login?next=/posts"
            className="inline-flex min-h-9 items-center rounded-xl bg-gold px-4 text-xs font-semibold text-ink hover:bg-gold-hover"
          >
            Sign in to post
          </Link>
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Filter posts by role">
          {ROLE_FILTERS.map((f) => (
            <button
              key={f.value}
              type="button"
              role="tab"
              aria-selected={role === f.value}
              onClick={() => setRole(f.value)}
              className={chip(role === f.value)}
            >
              {f.label}
            </button>
          ))}
        </div>
        <input
          type="text"
          value={city}
          onChange={(e) => setCity(e.target.value)}
          placeholder="Filter city…"
          className="min-h-9 w-36 rounded-full border border-line bg-input px-3 text-xs text-paper placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-gold"
        />
      </div>

      {/* Feed */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-36 animate-pulse rounded-2xl border border-line bg-card" />
          ))}
        </div>
      ) : posts.length === 0 ? (
        <div className="rounded-2xl border border-line bg-card p-8 text-center">
          <Sparkles className="mx-auto size-7 text-[var(--gold-text)]" aria-hidden="true" />
          <h3 className="mt-2 font-display text-xl text-paper">No posts yet</h3>
          <p className="mt-1 text-sm text-muted">Be the first to share an update, menu photo, or service spotlight.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {posts.map((post) => {
            const badge = roleBadgeMeta(post.authorRoleBadge);
            const initials = (post.authorName || post.authorHandle || "A").slice(0, 2).toUpperCase();
            return (
              <article key={post.id} className="rounded-2xl border border-line bg-card p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="flex size-10 shrink-0 items-center justify-center rounded-full border border-gold/40 bg-[var(--surface)] text-xs font-bold text-[var(--gold-text)]">
                      {initials}
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-paper">{post.authorName || "Azantix member"}</span>
                        <span
                          className={
                            badge.tone === "gold"
                              ? "rounded-full border border-gold/40 bg-gold/15 px-2 py-0.5 text-[11px] font-semibold text-[var(--gold-text)]"
                              : "rounded-full border border-line bg-[var(--surface)] px-2 py-0.5 text-[11px] font-semibold text-muted"
                          }
                        >
                          {badge.label}
                        </span>
                        {post.authorRoleBadge === "ORGANIZER" && (
                          <OrganiserTierBadge tier={post.organizerTier} size="sm" compact />
                        )}
                        {post.isPreviewSample && (
                          <span className="rounded-full border border-line bg-[var(--surface)] px-2 py-0.5 text-[10px] font-semibold text-muted">
                            Preview sample
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                        {post.authorHandle && <span>@{post.authorHandle}</span>}
                        {post.city && (
                          <span className="inline-flex items-center gap-0.5">
                            <MapPin className="size-3" aria-hidden="true" />
                            {post.city}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {post.shopSlug && (
                    <Link
                      href={
                        isPreview
                          ? `/shops/${encodeURIComponent(post.shopSlug)}?preview=sample`
                          : `/shops/${encodeURIComponent(post.shopSlug)}`
                      }
                      className="inline-flex shrink-0 items-center gap-1 rounded-full border border-gold/40 bg-gold/10 px-3 py-1 text-xs font-semibold text-[var(--gold-text)] hover:bg-gold/20"
                    >
                      <Store className="size-3.5" aria-hidden="true" />
                      {post.shopName || "View shop"}
                    </Link>
                  )}
                </div>

                <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-paper">{post.caption}</p>

                {post.imageUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={post.imageUrl} alt="" className="mt-3 max-h-96 w-full rounded-xl object-cover" />
                )}

                <div className="mt-3 flex items-center justify-between border-t border-line pt-2.5">
                  <button
                    type="button"
                    onClick={() => handleLike(post.id)}
                    className={
                      "inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-semibold transition-colors " +
                      (post.likedByMe ? "text-[var(--gold-text)]" : "text-muted hover:text-paper")
                    }
                  >
                    <Heart className={"size-4 " + (post.likedByMe ? "fill-[var(--gold)] text-[var(--gold)]" : "")} />
                    {post.likeCount}
                  </button>
                  {post.shopSlug && (
                    <Link
                      href={
                        isPreview
                          ? `/shops/${encodeURIComponent(post.shopSlug)}?preview=sample`
                          : `/shops/${encodeURIComponent(post.shopSlug)}`
                      }
                      className="text-xs font-semibold text-[var(--gold-text)] hover:underline"
                    >
                      View menu / price list →
                    </Link>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
