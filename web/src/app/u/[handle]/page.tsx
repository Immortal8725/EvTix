"use client";

import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { ArrowLeft, Calendar, Flame, Lock, MapPin, QrCode, Repeat2, Star, Store, Users } from "lucide-react";
import { getToken, getUser } from "@/lib/api";
import { Skeleton } from "@/components/states";
import { ConnectionsModal, FollowActionButton, ShareProfileModal, SocialAvatar } from "@/components/social-ui";
import { OrganiserTierBadge } from "@/components/organiser-tier-badge";
import { WallPostCard } from "@/components/wall-post-card";
import { RepostModal, ShareItemModal, type RepostTarget } from "@/components/repost-share-modals";
import { fetchPublicProfile, normalizeHandle, type SocialProfile } from "@/lib/social";
import {
  adaptiveProfileTabs,
  fetchMyShops,
  fetchUserWall,
  formatZar,
  PREVIEW_SAMPLE_WALL,
  shopTypeLabel,
  togglePostLike,
  urgentBadgeText,
  type ShopSummary,
  type SocialPost,
  type UserWallResponse,
} from "@/lib/shops";

const PREVIEW_PROFILE: SocialProfile = {
  userId: "preview-u-wall",
  handle: "kasi_flame_host",
  displayName: "Thabo Mokoena (Preview sample)",
  bio: "Pretoria rooftop organiser & rapid event caterer. Building unforgettable nights & hot plates across Gauteng.",
  avatarUrl: null,
  isPrivate: false,
  followerCount: 1240,
  followingCount: 186,
  friendCount: 42,
  followStatus: "NONE",
  followsYou: false,
  isFriend: false,
  isSelf: false,
  canViewDetails: true,
};

function PublicProfileInner() {
  const params = useParams<{ handle: string }>();
  const searchParams = useSearchParams();
  const isPreview = searchParams.get("preview") === "sample";
  const rawHandle = typeof params?.handle === "string" ? decodeURIComponent(params.handle) : "";
  const handle = normalizeHandle(rawHandle);

  const [profile, setProfile] = useState<SocialProfile | null>(isPreview ? PREVIEW_PROFILE : null);
  const [wall, setWall] = useState<UserWallResponse | null>(isPreview ? PREVIEW_SAMPLE_WALL : null);
  const [activeTab, setActiveTab] = useState<"wall" | "shop" | "events">("wall");
  const [notFound, setNotFound] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [listMode, setListMode] = useState<"followers" | "following" | null>(null);

  // Viewer roles for reposting
  const [myShops, setMyShops] = useState<ShopSummary[]>([]);
  const [viewerCanOrg, setViewerCanOrg] = useState(false);
  const [repostTarget, setRepostTarget] = useState<RepostTarget | null>(null);
  const [sharePost, setSharePost] = useState<SocialPost | null>(null);

  useEffect(() => {
    if (isPreview) {
      setProfile(PREVIEW_PROFILE);
      setWall(PREVIEW_SAMPLE_WALL);
      setNotFound(false);
      return;
    }
    if (!handle) {
      setNotFound(true);
      return;
    }
    let live = true;
    setProfile(null);
    setWall(null);
    setNotFound(false);
    fetchPublicProfile(handle)
      .then((p) => { if (live) setProfile(p); })
      .catch(() => { if (live) setNotFound(true); });
    fetchUserWall(handle)
      .then((w) => { if (live) setWall(w); })
      .catch(() => { if (live) setWall(null); });
    return () => { live = false; };
  }, [handle, isPreview]);

  useEffect(() => {
    if (isPreview || !getToken()) return;
    const u = getUser();
    const r = (u?.role || "").toLowerCase();
    setViewerCanOrg(r === "organizer" || r === "admin");
    fetchMyShops().then((res) => setMyShops(res.shops || [])).catch(() => {});
  }, [isPreview]);

  if (notFound) {
    return (
      <div className="mx-auto max-w-md space-y-4 py-10 text-center">
        <h1 className="font-display text-3xl text-paper">Profile not found</h1>
        <p className="text-sm text-muted">We couldn&apos;t find @{handle || "that handle"} on Azantix.</p>
        <Link href="/explore?view=people" className="inline-flex min-h-10 items-center rounded-xl bg-gold px-5 text-sm font-semibold text-ink">
          Search people
        </Link>
      </div>
    );
  }

  if (!profile) {
    return <Skeleton lines={4} label="Loading profile…" />;
  }

  const tabs = adaptiveProfileTabs(wall);

  async function handleLike(postId: string) {
    if (!wall) return;
    if (isPreview) {
      setWall({
        ...wall,
        posts: wall.posts.map((p) =>
          p.id === postId
            ? { ...p, likedByMe: !p.likedByMe, likeCount: p.likedByMe ? Math.max(0, p.likeCount - 1) : p.likeCount + 1 }
            : p,
        ),
      });
      return;
    }
    try {
      const res = await togglePostLike(postId);
      setWall({
        ...wall,
        posts: wall.posts.map((p) => (p.id === postId ? { ...p, likedByMe: res.liked, likeCount: res.likeCount } : p)),
      });
    } catch {
      /* ignore unauthenticated */
    }
  }

  return (
    <div className="-mx-4 -mt-6 w-auto max-w-3xl pb-10 md:mx-auto">
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <Link href="/explore?view=people" className="inline-flex items-center gap-1.5 text-sm font-semibold text-paper hover:text-gold">
          <ArrowLeft className="size-4" aria-hidden="true" />
          <span>@{profile.handle}</span>
        </Link>
        <div className="flex items-center gap-2">
          {wall?.organizerEmblem && wall.organizerEmblem !== "NONE" && (
            <OrganiserTierBadge tier={wall.organizerTier} compact />
          )}
          {profile.isPrivate && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--surface)] px-2.5 py-1 text-[11px] font-semibold text-muted">
              <Lock className="size-3 text-gold" aria-hidden="true" />
              Private
            </span>
          )}
        </div>
      </div>

      {isPreview && (
        <div className="mx-4 mt-3 rounded-xl border border-gold/40 bg-gold/10 px-3.5 py-2 text-xs font-semibold text-[var(--gold-text)]">
          Preview sample mode — showing clearly labelled sample Wall, adaptive role tabs, and reposts.
        </div>
      )}

      <header className="px-4 pb-5 pt-4">
        <div className="flex items-center gap-5">
          <SocialAvatar name={profile.displayName} src={profile.avatarUrl} size="lg" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate text-lg font-semibold text-paper">{profile.displayName}</h1>
              {wall?.organizerEmblem && wall.organizerEmblem !== "NONE" && (
                <OrganiserTierBadge tier={wall.organizerTier} compact />
              )}
              {profile.isFriend && (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-gold/15 px-2.5 py-0.5 text-xs font-semibold text-gold">
                  <Users className="size-3" aria-hidden="true" />
                  Friends
                </span>
              )}
            </div>
            <p className="text-xs text-muted">@{profile.handle}</p>

            {/* Active role pills */}
            {wall && (wall.shops.length > 0 || wall.roles.canPostAsOrganizer) && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {wall.shops.length > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-gold/40 bg-gold/10 px-2.5 py-0.5 text-[11px] font-semibold text-[var(--gold-text)]">
                    <Store className="size-3" aria-hidden="true" />
                    {shopTypeLabel(wall.shops[0].shopType)}
                  </span>
                )}
                {wall.roles.canPostAsOrganizer && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-line bg-[var(--surface)] px-2.5 py-0.5 text-[11px] font-semibold text-paper">
                    <Calendar className="size-3 text-gold" aria-hidden="true" />
                    Organiser
                  </span>
                )}
              </div>
            )}

            <div className="mt-3 flex gap-7 text-left">
              <button type="button" onClick={() => setListMode("followers")} className="text-left hover:opacity-80">
                <span className="block text-lg font-semibold text-paper">{profile.followerCount}</span>
                <span className="text-xs text-muted">{profile.followerCount === 1 ? "follower" : "followers"}</span>
              </button>
              <button type="button" onClick={() => setListMode("following")} className="text-left hover:opacity-80">
                <span className="block text-lg font-semibold text-paper">{profile.followingCount}</span>
                <span className="text-xs text-muted">following</span>
              </button>
              <div>
                <span className="block text-lg font-semibold text-paper">{profile.friendCount}</span>
                <span className="text-xs text-muted">{profile.friendCount === 1 ? "friend" : "friends"}</span>
              </div>
            </div>
          </div>
        </div>

        {profile.bio ? <p className="mt-3 whitespace-pre-line text-sm text-paper">{profile.bio}</p> : null}

        <div className="mt-4 flex gap-2">
          {profile.isSelf ? (
            <Link
              href="/tickets?edit=1"
              className="inline-flex min-h-10 flex-1 items-center justify-center rounded-lg bg-[var(--surface)] px-4 text-sm font-semibold text-paper hover:opacity-90"
            >
              Edit profile
            </Link>
          ) : (
            <FollowActionButton
              handle={profile.handle}
              status={profile.followStatus}
              followsYou={profile.followsYou}
              isFriend={profile.isFriend}
              isSelf={profile.isSelf}
              returnPath={"/u/" + encodeURIComponent(profile.handle)}
              onChanged={(rel) =>
                setProfile((prev) =>
                  prev
                    ? {
                        ...prev,
                        followStatus: rel.followStatus,
                        followsYou: rel.followsYou,
                        isFriend: rel.isFriend,
                        followerCount: rel.followerCount,
                        followingCount: rel.followingCount,
                        canViewDetails: !prev.isPrivate || prev.isSelf || rel.followStatus === "ACCEPTED",
                      }
                    : prev,
                )
              }
            />
          )}
          <button
            type="button"
            onClick={() => setShareOpen(true)}
            className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg bg-[var(--surface)] px-4 text-sm font-semibold text-paper hover:opacity-90"
          >
            <QrCode className="size-4 text-gold" aria-hidden="true" />
            <span>Share profile</span>
          </button>
        </div>
      </header>

      {/* Adaptive Profile Tabs: Wall · Shop / Menu (or Services) · Events */}
      {profile.canViewDetails ? (
        <>
          <div role="tablist" aria-label="Profile sections" className="flex border-y border-line px-4">
            {tabs.map((t) => {
              const on = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={on}
                  onClick={() => setActiveTab(t.id)}
                  className={
                    "inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 border-b-2 px-3 text-sm font-semibold transition-colors " +
                    (on ? "border-gold text-gold" : "border-transparent text-muted hover:text-paper")
                  }
                >
                  <span>{t.label}</span>
                  {typeof t.count === "number" && (
                    <span className="rounded-full bg-[var(--surface)] px-2 py-0.5 text-[11px] text-muted">{t.count}</span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="px-4 pt-5">
            {activeTab === "wall" && (
              wall && wall.posts.length > 0 ? (
                <div className="space-y-4">
                  {wall.posts.map((post) => (
                    <WallPostCard
                      key={post.id}
                      post={post}
                      onLike={handleLike}
                      onRepost={(p) =>
                        setRepostTarget({
                          kind: "post",
                          id: p.id,
                          title: p.caption || `Post by @${p.authorHandle || profile.handle}`,
                          subtitle: `@${p.authorHandle || profile.handle}`,
                        })
                      }
                      onShare={(p) => setSharePost(p)}
                    />
                  ))}
                </div>
              ) : (
                <div className="rounded-2xl border border-line bg-[var(--card-bg)] p-8 text-center">
                  <Repeat2 className="mx-auto size-7 text-[var(--gold-text)]" aria-hidden="true" />
                  <h2 className="mt-2 text-base font-semibold text-paper">Nothing on @{profile.handle}&apos;s Wall yet</h2>
                  <p className="mt-1 text-xs text-muted">Posts and reposts from @{profile.handle} will appear here.</p>
                </div>
              )
            )}

            {activeTab === "shop" && wall && (
              <div className="space-y-3">
                {wall.shops.map((shop) => {
                  const urgentText = urgentBadgeText(shop);
                  return (
                    <div key={shop.id} className="rounded-2xl border border-line bg-[var(--card-bg)] p-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h2 className="text-base font-semibold text-paper">{shop.name}</h2>
                            <span className="rounded-full border border-gold/40 bg-gold/10 px-2.5 py-0.5 text-[11px] font-semibold text-[var(--gold-text)]">
                              {shopTypeLabel(shop.shopType)}
                            </span>
                          </div>
                          {shop.bio && <p className="mt-1.5 text-sm text-muted">{shop.bio}</p>}
                          <div className="mt-2.5 flex flex-wrap items-center gap-3 text-xs text-muted">
                            {shop.city && (
                              <span className="inline-flex items-center gap-1">
                                <MapPin className="size-3.5" aria-hidden="true" />
                                {shop.city}
                              </span>
                            )}
                            {shop.ratingCount > 0 && (
                              <span className="inline-flex items-center gap-1 font-semibold text-paper">
                                <Star className="size-3.5 fill-gold text-gold" aria-hidden="true" />
                                {shop.ratingAvg.toFixed(1)} ({shop.ratingCount})
                              </span>
                            )}
                            {shop.minPriceCents != null && (
                              <span>From {formatZar(shop.minPriceCents)}</span>
                            )}
                          </div>
                          {urgentText && (
                            <p className="mt-2 inline-flex items-center gap-1 rounded-full border border-gold/40 bg-gold/10 px-2.5 py-1 text-[11px] font-semibold text-[var(--gold-text)]">
                              <Flame className="size-3.5" aria-hidden="true" />
                              {urgentText}
                            </p>
                          )}
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setRepostTarget({
                                kind: "shop",
                                id: shop.id,
                                title: shop.name,
                                subtitle: `${shopTypeLabel(shop.shopType)} · ${shop.city}`,
                              })
                            }
                            className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-line bg-[var(--surface)] px-3 text-xs font-semibold text-paper hover:border-gold"
                          >
                            <Repeat2 className="size-3.5 text-[var(--gold-text)]" aria-hidden="true" />
                            Repost
                          </button>
                          <Link
                            href={"/shops/" + encodeURIComponent(shop.slug)}
                            className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-gold px-4 text-xs font-semibold text-ink hover:bg-gold-hover"
                          >
                            <Store className="size-3.5" aria-hidden="true" />
                            Open storefront
                          </Link>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {activeTab === "events" && wall && (
              wall.events.length > 0 ? (
                <div className="space-y-3">
                  {wall.events.map((ev) => (
                    <div key={ev.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-[var(--card-bg)] p-4">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="rounded-full border border-gold/30 bg-gold/10 px-2 py-0.5 text-[10px] font-semibold uppercase text-[var(--gold-text)]">
                            {ev.category}
                          </span>
                          <span className="text-xs text-muted">{ev.city}</span>
                        </div>
                        <h3 className="mt-1 truncate text-base font-semibold text-paper">{ev.title}</h3>
                        <p className="text-xs text-muted">{ev.venueName}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setRepostTarget({
                              kind: "event",
                              id: ev.id,
                              title: ev.title,
                              subtitle: `${ev.venueName} · ${ev.city}`,
                            })
                          }
                          className="inline-flex min-h-9 items-center gap-1 rounded-xl border border-line bg-[var(--surface)] px-3 text-xs font-semibold text-paper hover:border-gold"
                        >
                          <Repeat2 className="size-3.5 text-[var(--gold-text)]" aria-hidden="true" />
                          Repost
                        </button>
                        <Link
                          href={"/events/" + encodeURIComponent(ev.slug)}
                          className="inline-flex min-h-9 items-center rounded-xl bg-gold px-3.5 text-xs font-semibold text-ink hover:bg-gold-hover"
                        >
                          Tickets
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="rounded-2xl border border-line bg-[var(--card-bg)] p-8 text-center">
                  <Calendar className="mx-auto size-7 text-[var(--gold-text)]" aria-hidden="true" />
                  <h2 className="mt-2 text-base font-semibold text-paper">No published events yet</h2>
                  <p className="mt-1 text-xs text-muted">Upcoming events hosted by @{profile.handle} will show here.</p>
                </div>
              )
            )}
          </div>
        </>
      ) : (
        <div className="border-t border-line px-4 py-8">
          <div className="mx-auto max-w-xs rounded-2xl border border-line bg-[var(--card-bg)] p-6 text-center">
            <Lock className="mx-auto size-7 text-gold" aria-hidden="true" />
            <h2 className="mt-3 text-base font-semibold text-paper">This account is private</h2>
            <p className="mt-1 text-xs text-muted">
              {profile.followStatus === "PENDING"
                ? "Your follow request is waiting for approval."
                : "Follow this account to see their Wall, shops, and event activity."}
            </p>
          </div>
        </div>
      )}

      <ShareProfileModal
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        handle={profile.handle}
        displayName={profile.displayName}
        avatarUrl={profile.avatarUrl}
      />

      <ConnectionsModal
        open={listMode !== null}
        mode={listMode || "followers"}
        handle={profile.handle}
        onClose={() => setListMode(null)}
      />

      <RepostModal
        open={repostTarget !== null}
        onClose={() => setRepostTarget(null)}
        target={repostTarget}
        roles={{ canPostPersonal: true, canPostAsShop: myShops.length > 0, canPostAsOrganizer: viewerCanOrg }}
        myShops={myShops}
        isPreview={isPreview}
        onReposted={(created) => {
          if (profile.isSelf && wall) {
            setWall({ ...wall, posts: [created, ...wall.posts] });
          }
        }}
      />

      <ShareItemModal
        open={sharePost !== null}
        onClose={() => setSharePost(null)}
        title={sharePost?.authorName || "@" + profile.handle}
        text={sharePost?.caption?.slice(0, 140) || `Check out @${profile.handle} on Azantix`}
        url={"/u/" + encodeURIComponent(profile.handle)}
        isPreview={isPreview}
      />
    </div>
  );
}

export default function PublicProfilePage() {
  return (
    <Suspense fallback={<Skeleton lines={4} label="Loading profile…" />}>
      <PublicProfileInner />
    </Suspense>
  );
}
