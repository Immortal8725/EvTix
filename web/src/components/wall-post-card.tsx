"use client";

import Link from "next/link";
import { Calendar, Flame, Heart, MapPin, Repeat2, Share2, Star, Store } from "lucide-react";
import { OrganiserTierBadge } from "@/components/organiser-tier-badge";
import { roleBadgeMeta, shopTypeLabel, type SocialPost } from "@/lib/shops";

export function WallPostCard({
  post,
  onLike,
  onRepost,
  onShare,
}: {
  post: SocialPost;
  onLike?: (postId: string) => void;
  onRepost?: (post: SocialPost) => void;
  onShare?: (post: SocialPost) => void;
}) {
  const badge = roleBadgeMeta(post.authorRoleBadge);
  const isRepost = Boolean(post.repostedPost || post.repostedShop || post.repostedEvent);
  const authorHandle = post.authorHandle || "member";
  const authorName = post.authorName || (post.authorHandle ? "@" + post.authorHandle : "Azantix member");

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
              {post.city && (
                <span className="inline-flex items-center gap-0.5">
                  <MapPin className="size-3" aria-hidden="true" />
                  {post.city}
                </span>
              )}
            </div>
          </div>
        </div>

        {post.shopSlug && post.shopName && (
          <Link
            href={"/shops/" + encodeURIComponent(post.shopSlug)}
            className="inline-flex shrink-0 items-center gap-1 rounded-full border border-gold/40 bg-gold/10 px-2.5 py-1 text-[11px] font-semibold text-[var(--gold-text)] hover:bg-gold/20"
          >
            <Store className="size-3" aria-hidden="true" />
            {post.shopName}
          </Link>
        )}
      </div>

      {post.caption && (
        <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-paper">{post.caption}</p>
      )}

      {post.imageUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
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
        <button
          type="button"
          onClick={() => onLike?.(post.id)}
          aria-pressed={post.likedByMe}
          className={
            "inline-flex min-h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors " +
            (post.likedByMe
              ? "border-gold bg-gold/15 text-[var(--gold-text)]"
              : "border-line bg-[var(--surface)] text-paper hover:border-gold")
          }
        >
          <Heart className={"size-3.5 " + (post.likedByMe ? "fill-gold text-gold" : "")} aria-hidden="true" />
          {post.likeCount}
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
    </article>
  );
}
