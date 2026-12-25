"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  BadgeCheck,
  Calendar,
  ChevronRight,
  Flame,
  Grid3X3,
  Heart,
  Link2,
  Lock,
  MapPin,
  Menu,
  MessageCircle,
  Plus,
  Repeat2,
  Settings,
  Share2,
  Sparkles,
  Star,
  Store,
  Ticket,
  UserPlus,
  X,
} from "lucide-react";
import { getToken, getUser } from "@/lib/api";
import { Skeleton } from "@/components/states";
import {
  ConnectionsModal,
  EditProfileModal,
  FollowActionButton,
  ShareProfileModal,
  SocialAvatar,
} from "@/components/social-ui";
import { OrganiserTierBadge } from "@/components/organiser-tier-badge";
import { WallPostCard } from "@/components/wall-post-card";
import { RepostModal, ShareItemModal, type RepostTarget } from "@/components/repost-share-modals";
import { CreateSheet } from "@/components/create-sheet";
import {
  fetchPublicProfile,
  normalizeHandle,
  searchPeople,
  type SocialProfile,
} from "@/lib/social";
import {
  fetchMyShops,
  fetchUserWall,
  formatZar,
  browseShops,
  PREVIEW_SAMPLE_WALL,
  shopTypeLabel,
  togglePostLike,
  urgentBadgeText,
  type ShopSummary,
  type SocialPost,
  type UserWallResponse,
} from "@/lib/shops";
import {
  buildProfileGridTabs,
  classifyGridTile,
  extractBioLinks,
  formatStatCount,
  postBelongsToProfile,
  prependUniquePost,
  profileDashboardSummary,
  subscribePostCreated,
  type ProfileGridTabId,
} from "@/lib/profile-grid";

export const PREVIEW_PROFILE: SocialProfile = {
  userId: "preview-u-wall",
  handle: "kasi_flame_host",
  displayName: "Thabo Mokoena (Preview sample)",
  bio: "Pretoria rooftop organiser & rapid event caterer. azantix.co.za",
  avatarUrl: null,
  isPrivate: false,
  followerCount: 1240,
  followingCount: 186,
  friendCount: 42,
  followStatus: "NONE",
  followsYou: false,
  isFriend: false,
  isSelf: true,
  canViewDetails: true,
};

type DiscoverCard = {
  id: string;
  name: string;
  subtitle: string;
  avatarUrl?: string | null;
  href: string;
  kind: "person" | "shop";
  handle?: string;
};

export function InstagramProfile({
  handle: rawHandle,
  initialProfile = null,
  isPreview = false,
}: {
  handle: string;
  initialProfile?: SocialProfile | null;
  isPreview?: boolean;
}) {
  const handle = normalizeHandle(rawHandle);
  const [profile, setProfile] = useState<SocialProfile | null>(
    isPreview ? PREVIEW_PROFILE : initialProfile,
  );
  const [wall, setWall] = useState<UserWallResponse | null>(
    isPreview ? PREVIEW_SAMPLE_WALL : null,
  );
  const [activeTab, setActiveTab] = useState<ProfileGridTabId>("posts");
  const [notFound, setNotFound] = useState(false);

  // Modals & drawers
  const [createOpen, setCreateOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [listMode, setListMode] = useState<"followers" | "following" | null>(null);
  const [selectedPost, setSelectedPost] = useState<SocialPost | null>(null);
  const [repostTarget, setRepostTarget] = useState<RepostTarget | null>(null);
  const [sharePost, setSharePost] = useState<SocialPost | null>(null);

  // Collapsible Discover people carousel
  const [discoverOpen, setDiscoverOpen] = useState(false);
  const [discoverCards, setDiscoverCards] = useState<DiscoverCard[]>([]);
  const [discoverLoaded, setDiscoverLoaded] = useState(false);
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(new Set());

  // Viewer roles for reposting
  const [myShops, setMyShops] = useState<ShopSummary[]>([]);
  const [viewerCanOrg, setViewerCanOrg] = useState(false);

  const menuRef = useRef<HTMLDivElement>(null);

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
    setNotFound(false);
    if (!initialProfile || normalizeHandle(initialProfile.handle) !== handle) {
      setProfile(null);
      fetchPublicProfile(handle)
        .then((p) => {
          if (live) setProfile(p);
        })
        .catch(() => {
          if (live) setNotFound(true);
        });
    } else {
      setProfile(initialProfile);
    }
    setWall(null);
    fetchUserWall(handle)
      .then((w) => {
        if (live) setWall(w);
      })
      .catch(() => {
        if (live) setWall(null);
      });
    return () => {
      live = false;
    };
  }, [handle, initialProfile, isPreview]);

  useEffect(() => {
    if (isPreview || !getToken()) return;
    const u = getUser();
    const r = (u?.role || "").toLowerCase();
    setViewerCanOrg(r === "organizer" || r === "admin");
    fetchMyShops()
      .then((res) => setMyShops(res.shops || []))
      .catch(() => {});
  }, [isPreview]);

  // Subscribe to newly published posts so own profile updates instantly without reload.
  useEffect(() => {
    if (!profile) return;
    return subscribePostCreated((created) => {
      const belongs =
        profile.isSelf ||
        postBelongsToProfile(created, { userId: profile.userId, handle: profile.handle });
      if (!belongs) return;
      setWall((prev) => {
        if (!prev) {
          return {
            handle: profile.handle,
            userId: profile.userId,
            posts: [created],
            shops: [],
            organizerTier: "FREE",
            organizerEmblem: "NONE",
            events: [],
            roles: { canPostPersonal: true, canPostAsShop: false, canPostAsOrganizer: false },
          };
        }
        return { ...prev, posts: prependUniquePost(prev.posts, created) };
      });
    });
  }, [profile]);

  // Close menu on outside click / Escape
  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: PointerEvent) => {
      if (e.target instanceof Node && !menuRef.current?.contains(e.target)) setMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  // Load real community profiles/shops when Discover people is opened
  useEffect(() => {
    if (!discoverOpen || discoverLoaded || isPreview) return;
    let live = true;
    setDiscoverLoaded(true);
    Promise.all([
      searchPeople("", 10).catch(() => ({ people: [] as SocialProfile[], query: "" })),
      browseShops({}).catch(() => ({ shops: [] as ShopSummary[], total: 0 })),
    ]).then(([peopleRes, shopsRes]) => {
      if (!live) return;
      const cards: DiscoverCard[] = [];
      for (const p of peopleRes.people || []) {
        if (profile && (p.userId === profile.userId || normalizeHandle(p.handle) === normalizeHandle(profile.handle))) {
          continue;
        }
        cards.push({
          id: "u-" + p.userId,
          name: p.displayName || "@" + p.handle,
          subtitle: "@" + p.handle,
          avatarUrl: p.avatarUrl,
          href: "/u/" + encodeURIComponent(p.handle),
          kind: "person",
          handle: p.handle,
        });
      }
      for (const s of (shopsRes.shops || []).slice(0, 6)) {
        cards.push({
          id: "s-" + s.id,
          name: s.name,
          subtitle: [shopTypeLabel(s.shopType), s.city].filter(Boolean).join(" · "),
          avatarUrl: s.logoUrl || s.coverUrl,
          href: "/shops/" + encodeURIComponent(s.slug),
          kind: "shop",
        });
      }
      setDiscoverCards(cards.slice(0, 12));
    });
    return () => {
      live = false;
    };
  }, [discoverOpen, discoverLoaded, isPreview, profile]);

  if (notFound) {
    return (
      <div className="mx-auto max-w-md space-y-4 px-4 py-12 text-center">
        <h1 className="font-display text-3xl text-paper">Profile not found</h1>
        <p className="text-sm text-muted">
          We couldn&apos;t find @{handle || "that handle"} on Azantix.
        </p>
        <Link
          href="/explore"
          className="inline-flex min-h-11 items-center rounded-xl bg-gold px-5 text-sm font-semibold text-ink hover:bg-gold-hover"
        >
          Back to Explore
        </Link>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="mx-auto max-w-xl px-4 py-8">
        <Skeleton lines={5} label="Loading profile…" />
      </div>
    );
  }

  const tabs = buildProfileGridTabs(wall, { isSelf: profile.isSelf });
  const visibleTabIds = new Set(tabs.map((t) => t.id));
  const currentTab: ProfileGridTabId = visibleTabIds.has(activeTab) ? activeTab : "posts";

  const posts = wall?.posts ?? [];
  const reposts = posts.filter((p) => !!(p.repostedPost || p.repostedShop || p.repostedEvent));
  const { text: cleanBio, links: bioLinks } = extractBioLinks(profile.bio);
  const visibleDiscover = discoverCards.filter((c) => !dismissedIds.has(c.id));

  async function handleLike(postId: string) {
    if (isPreview) {
      const updateList = (list: SocialPost[]) =>
        list.map((p) =>
          p.id === postId
            ? { ...p, likedByMe: !p.likedByMe, likeCount: p.likedByMe ? Math.max(0, p.likeCount - 1) : p.likeCount + 1 }
            : p,
        );
      setWall((prev) => (prev ? { ...prev, posts: updateList(prev.posts) } : prev));
      setSelectedPost((prev) =>
        prev && prev.id === postId
          ? { ...prev, likedByMe: !prev.likedByMe, likeCount: prev.likedByMe ? Math.max(0, prev.likeCount - 1) : prev.likeCount + 1 }
          : prev,
      );
      return;
    }
    try {
      const res = await togglePostLike(postId);
      setWall((prev) =>
        prev
          ? { ...prev, posts: prev.posts.map((p) => (p.id === postId ? { ...p, likedByMe: res.liked, likeCount: res.likeCount } : p)) }
          : prev,
      );
      setSelectedPost((prev) =>
        prev && prev.id === postId ? { ...prev, likedByMe: res.liked, likeCount: res.likeCount } : prev,
      );
    } catch {
      /* unauthenticated */
    }
  }

  return (
    <div className="mx-auto w-full max-w-xl pb-24">
      {/* Top Instagram-style Profile Header Bar */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-line/70 bg-page/95 px-3 py-2.5 backdrop-blur">
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          aria-label="Create post, shop, or event"
          className="inline-flex size-10 items-center justify-center rounded-full text-paper transition-colors hover:bg-[var(--surface)]"
        >
          <Plus className="size-6 stroke-[2.2]" aria-hidden="true" />
        </button>

        <div className="flex min-w-0 items-center gap-1.5 px-2">
          {profile.isPrivate && <Lock className="size-3.5 shrink-0 text-muted" aria-label="Private account" />}
          <h1 className="truncate text-base font-bold tracking-tight text-paper">
            {profile.handle}
          </h1>
          {wall?.organizerEmblem && wall.organizerEmblem !== "NONE" ? (
            <OrganiserTierBadge tier={wall.organizerTier} compact />
          ) : wall?.roles?.canPostAsOrganizer ? (
            <BadgeCheck className="size-4 shrink-0 text-gold" aria-label="Verified organiser" />
          ) : null}
        </div>

        <div ref={menuRef} className="relative">
          <button
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            aria-expanded={menuOpen}
            aria-label="Profile menu and settings"
            className="inline-flex size-10 items-center justify-center rounded-full text-paper transition-colors hover:bg-[var(--surface)]"
          >
            <Menu className="size-6" aria-hidden="true" />
          </button>

          {menuOpen && (
            <div
              role="menu"
              className="absolute right-0 top-full z-40 mt-1.5 w-60 rounded-2xl border border-line bg-[var(--card-bg)] p-1.5 text-sm text-paper shadow-2xl"
            >
              <Link
                href="/tickets"
                role="menuitem"
                onClick={() => setMenuOpen(false)}
                className="flex min-h-10 items-center gap-2.5 rounded-xl px-3 font-medium hover:bg-[var(--surface)]"
              >
                <Ticket className="size-4 text-[var(--gold-text)]" aria-hidden="true" />
                My Tickets
              </Link>
              {profile.isSelf && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    setEditOpen(true);
                  }}
                  className="flex min-h-10 w-full items-center gap-2.5 rounded-xl px-3 text-left font-medium hover:bg-[var(--surface)]"
                >
                  <Settings className="size-4 text-[var(--gold-text)]" aria-hidden="true" />
                  Edit profile
                </button>
              )}
              <Link
                href="/shops/manage"
                role="menuitem"
                onClick={() => setMenuOpen(false)}
                className="flex min-h-10 items-center gap-2.5 rounded-xl px-3 font-medium hover:bg-[var(--surface)]"
              >
                <Store className="size-4 text-[var(--gold-text)]" aria-hidden="true" />
                Shop Manager
              </Link>
              <Link
                href="/organizer/tiers"
                role="menuitem"
                onClick={() => setMenuOpen(false)}
                className="flex min-h-10 items-center gap-2.5 rounded-xl px-3 font-medium hover:bg-[var(--surface)]"
              >
                <Sparkles className="size-4 text-[var(--gold-text)]" aria-hidden="true" />
                Organiser Tiers
              </Link>
              <Link
                href="/market"
                role="menuitem"
                onClick={() => setMenuOpen(false)}
                className="flex min-h-10 items-center gap-2.5 rounded-xl px-3 font-medium hover:bg-[var(--surface)]"
              >
                <Flame className="size-4 text-[var(--gold-text)]" aria-hidden="true" />
                Azantix Market
              </Link>
              <Link
                href="/posts"
                role="menuitem"
                onClick={() => setMenuOpen(false)}
                className="flex min-h-10 items-center gap-2.5 rounded-xl px-3 font-medium hover:bg-[var(--surface)]"
              >
                <Grid3X3 className="size-4 text-[var(--gold-text)]" aria-hidden="true" />
                Community Posts
              </Link>
            </div>
          )}
        </div>
      </header>

      {isPreview && (
        <div className="mx-4 mt-3 rounded-xl border border-gold/40 bg-gold/10 px-3.5 py-2 text-xs font-semibold text-[var(--gold-text)]">
          Preview sample mode — showcasing the Instagram-style Azantix Profile layout.
        </div>
      )}

      {/* Hero Row: Circular Avatar + Display Name & 3-Column Stats */}
      <section className="px-4 pt-4">
        <div className="flex items-center gap-5">
          {/* Avatar with optional gold + badge on own profile */}
          <div className="relative shrink-0">
            <div className="rounded-full bg-gradient-to-tr from-gold via-gold/60 to-gold/25 p-[2px]">
              <div className="rounded-full bg-page p-[2px]">
                <SocialAvatar name={profile.displayName || profile.handle} src={profile.avatarUrl} size="lg" />
              </div>
            </div>
            {profile.isSelf && (
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                aria-label="Create new post"
                title="Create new post"
                className="absolute bottom-0 right-0 flex size-7 items-center justify-center rounded-full border-2 border-page bg-gold text-ink shadow-md transition-transform active:scale-95 hover:bg-gold-hover"
              >
                <Plus className="size-4 stroke-[2.6]" aria-hidden="true" />
              </button>
            )}
          </div>

          {/* Right: Bold Display Name + 3 horizontal stat columns */}
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] font-bold text-paper">
              {profile.displayName || "@" + profile.handle}
            </p>
            <div className="mt-2 grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setActiveTab("posts")}
                className="text-left transition-opacity hover:opacity-80"
              >
                <p className="text-[17px] font-bold leading-tight text-paper">
                  {formatStatCount(posts.length)}
                </p>
                <p className="text-xs text-muted">posts</p>
              </button>

              <button
                type="button"
                disabled={!profile.canViewDetails}
                onClick={() => setListMode("followers")}
                className="text-left transition-opacity hover:opacity-80 disabled:opacity-60"
              >
                <p className="text-[17px] font-bold leading-tight text-paper">
                  {formatStatCount(profile.followerCount)}
                </p>
                <p className="text-xs text-muted">followers</p>
              </button>

              <button
                type="button"
                disabled={!profile.canViewDetails}
                onClick={() => setListMode("following")}
                className="text-left transition-opacity hover:opacity-80 disabled:opacity-60"
              >
                <p className="text-[17px] font-bold leading-tight text-paper">
                  {formatStatCount(profile.followingCount)}
                </p>
                <p className="text-xs text-muted">following</p>
              </button>
            </div>
          </div>
        </div>

        {/* Bio, Clickable Link(s), and Subtle Role Pills */}
        <div className="mt-3 space-y-1.5">
          {cleanBio && (
            <p className="whitespace-pre-line text-sm leading-snug text-paper/90">
              {cleanBio}
            </p>
          )}

          {bioLinks.map((link) => (
            <a
              key={link.href}
              href={link.href}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--gold-text)] hover:underline"
            >
              <Link2 className="size-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{link.label}</span>
            </a>
          ))}

          {/* Handle + Role pills */}
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <span className="inline-flex items-center gap-1 rounded-full border border-line bg-[var(--surface)] px-2.5 py-1 text-xs font-medium text-paper">
              @{profile.handle}
            </span>
            {wall?.shops && wall.shops.length > 0 && (
              <Link
                href={"/shops/" + encodeURIComponent(wall.shops[0].slug)}
                className="inline-flex items-center gap-1 rounded-full border border-gold/40 bg-gold/10 px-2.5 py-1 text-xs font-semibold text-[var(--gold-text)] hover:border-gold"
              >
                <Store className="size-3" aria-hidden="true" />
                {wall.shops[0].name}
              </Link>
            )}
            {wall?.roles?.canPostAsOrganizer && (
              <span className="inline-flex items-center gap-1 rounded-full border border-gold/40 bg-gold/10 px-2.5 py-1 text-xs font-semibold text-[var(--gold-text)]">
                Organiser
              </span>
            )}
            {!wall?.shops?.length && !wall?.roles?.canPostAsOrganizer && (
              <span className="inline-flex items-center rounded-full border border-line bg-[var(--surface)] px-2.5 py-1 text-xs font-medium text-muted">
                Member
              </span>
            )}
            {profile.followsYou && !profile.isSelf && (
              <span className="inline-flex items-center rounded-full bg-gold/15 px-2.5 py-1 text-[11px] font-semibold text-[var(--gold-text)]">
                Follows you
              </span>
            )}
          </div>
        </div>

        {/* "Your dashboard" compact card — own profile only, real API counts only */}
        {profile.isSelf && (
          <Link
            href={wall?.roles?.canPostAsOrganizer ? "/organizer" : "/tickets"}
            className="mt-3.5 flex items-center justify-between gap-3 rounded-2xl border border-line bg-[var(--surface)] px-4 py-3 transition-colors hover:border-gold"
          >
            <div className="min-w-0">
              <p className="text-sm font-semibold text-paper">Your dashboard</p>
              <p className="mt-0.5 truncate text-xs text-muted">
                {profileDashboardSummary(wall)}
              </p>
            </div>
            <ChevronRight className="size-4 shrink-0 text-[var(--gold-text)]" aria-hidden="true" />
          </Link>
        )}

        {/* Action Button Row */}
        <div className="mt-3.5 flex items-center gap-2">
          {profile.isSelf ? (
            <>
              <button
                type="button"
                onClick={() => setEditOpen(true)}
                className="inline-flex min-h-9 flex-1 items-center justify-center rounded-xl border border-line bg-[var(--surface)] px-3 text-sm font-semibold text-paper transition-colors hover:border-gold"
              >
                Edit profile
              </button>
              <button
                type="button"
                onClick={() => setShareOpen(true)}
                className="inline-flex min-h-9 flex-1 items-center justify-center rounded-xl border border-line bg-[var(--surface)] px-3 text-sm font-semibold text-paper transition-colors hover:border-gold"
              >
                Share profile
              </button>
            </>
          ) : (
            <>
              <div className="flex-1 [&_button]:w-full [&_button]:min-h-9 [&_button]:rounded-xl">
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
                            canViewDetails: !prev.isPrivate || rel.followStatus === "ACCEPTED",
                          }
                        : prev,
                    )
                  }
                />
              </div>
              <Link
                href={"/messages?to=" + encodeURIComponent(profile.handle)}
                className="inline-flex min-h-9 flex-1 items-center justify-center gap-1.5 rounded-xl border border-line bg-[var(--surface)] px-3 text-sm font-semibold text-paper transition-colors hover:border-gold"
              >
                <MessageCircle className="size-4" aria-hidden="true" />
                Message
              </Link>
              <button
                type="button"
                onClick={() => setShareOpen(true)}
                aria-label="Share profile"
                className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl border border-line bg-[var(--surface)] text-paper transition-colors hover:border-gold"
              >
                <Share2 className="size-4" aria-hidden="true" />
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => setDiscoverOpen((o) => !o)}
            aria-expanded={discoverOpen}
            aria-label={discoverOpen ? "Hide discover people" : "Discover people"}
            title="Discover people"
            className={
              "inline-flex size-9 shrink-0 items-center justify-center rounded-xl border transition-colors " +
              (discoverOpen
                ? "border-gold bg-gold/15 text-[var(--gold-text)]"
                : "border-line bg-[var(--surface)] text-paper hover:border-gold")
            }
          >
            <UserPlus className="size-4" aria-hidden="true" />
          </button>
        </div>

        {/* Collapsible Discover People Horizontal Carousel */}
        {discoverOpen && (
          <div className="mt-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-paper">Discover people</h2>
              <Link href="/explore" className="text-xs font-semibold text-[var(--gold-text)] hover:underline">
                See all
              </Link>
            </div>
            {visibleDiscover.length === 0 ? (
              <p className="rounded-xl border border-line bg-[var(--surface)] px-3.5 py-3 text-xs text-muted">
                No suggestions right now — browse <Link href="/posts" className="text-[var(--gold-text)] underline">Community Posts</Link> or <Link href="/shops" className="text-[var(--gold-text)] underline">Shops</Link> to find people.
              </p>
            ) : (
              <div className="flex gap-2.5 overflow-x-auto pb-1">
                {visibleDiscover.map((card) => (
                  <div
                    key={card.id}
                    className="relative flex w-36 shrink-0 flex-col items-center rounded-2xl border border-line bg-[var(--card-bg)] p-3 text-center"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setDismissedIds((prev) => {
                          const next = new Set(prev);
                          next.add(card.id);
                          return next;
                        })
                      }
                      aria-label={"Dismiss " + card.name}
                      className="absolute right-1.5 top-1.5 inline-flex size-6 items-center justify-center rounded-full text-muted hover:bg-[var(--surface)] hover:text-paper"
                    >
                      <X className="size-3.5" aria-hidden="true" />
                    </button>
                    <Link href={card.href} className="mt-1">
                      <SocialAvatar name={card.name} src={card.avatarUrl} size="lg" />
                    </Link>
                    <Link
                      href={card.href}
                      className="mt-2 w-full truncate text-xs font-semibold text-paper hover:underline"
                    >
                      {card.name}
                    </Link>
                    <p className="w-full truncate text-[11px] text-muted">{card.subtitle}</p>
                    <Link
                      href={card.href}
                      className="mt-2.5 inline-flex min-h-8 w-full items-center justify-center rounded-lg bg-gold px-3 text-xs font-semibold text-ink hover:bg-gold-hover"
                    >
                      {card.kind === "shop" ? "View shop" : "View"}
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Content Area or Private Lock */}
      {profile.canViewDetails ? (
        <section className="mt-5">
          {/* Clean Instagram 3-Tab Icon Strip */}
          <div
            role="tablist"
            aria-label="Profile sections"
            className="grid border-y border-line"
            style={{ gridTemplateColumns: "repeat(" + tabs.length + ", minmax(0, 1fr))" }}
          >
            {tabs.map((tab) => {
              const active = currentTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-label={tab.label}
                  onClick={() => setActiveTab(tab.id)}
                  className={
                    "relative flex min-h-11 items-center justify-center gap-1.5 transition-colors " +
                    (active ? "text-paper" : "text-muted hover:text-paper")
                  }
                >
                  {tab.id === "posts" && <Grid3X3 className="size-5" aria-hidden="true" />}
                  {tab.id === "shop" && <Store className="size-5" aria-hidden="true" />}
                  {tab.id === "activity" && (
                    profile.isSelf
                      ? <Ticket className="size-5" aria-hidden="true" />
                      : <Calendar className="size-5" aria-hidden="true" />
                  )}
                  <span className="sr-only sm:not-sr-only sm:text-xs sm:font-semibold">{tab.label}</span>
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-4 bottom-0 h-0.5 rounded-full bg-gold"
                    />
                  )}
                </button>
              );
            })}
          </div>

          {/* TAB 1: 3-Column Visual Post Grid */}
          {currentTab === "posts" && (
            <div className="mt-0.5">
              {posts.length === 0 ? (
                <div className="mx-4 my-8 rounded-2xl border border-line bg-[var(--card-bg)] p-8 text-center">
                  <Grid3X3 className="mx-auto size-8 text-[var(--gold-text)]" aria-hidden="true" />
                  <p className="mt-3 text-base font-semibold text-paper">
                    {profile.isSelf ? "Share your first moment" : "No posts yet"}
                  </p>
                  <p className="mt-1 text-xs text-muted">
                    {profile.isSelf
                      ? "Photos, event recaps, and shop specials you publish appear right here in your grid."
                      : "When @" + profile.handle + " posts photos or updates, they'll appear here."}
                  </p>
                  {profile.isSelf && (
                    <button
                      type="button"
                      onClick={() => setCreateOpen(true)}
                      className="mt-4 inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-gold px-4 text-sm font-semibold text-ink hover:bg-gold-hover"
                    >
                      <Plus className="size-4" aria-hidden="true" />
                      Create post
                    </button>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-0.5 sm:gap-1">
                  {posts.map((post) => {
                    const tile = classifyGridTile(post);
                    return (
                      <button
                        key={post.id}
                        type="button"
                        onClick={() => setSelectedPost(post)}
                        aria-label={"Open post: " + (tile.excerpt || "Post")}
                        className="group relative aspect-[4/5] w-full overflow-hidden bg-[var(--surface)] text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold"
                      >
                        {tile.imageUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={tile.imageUrl}
                            alt={tile.excerpt || "Post photo"}
                            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                            loading="lazy"
                          />
                        ) : (
                          <div className="flex h-full w-full flex-col justify-between bg-gradient-to-br from-[var(--card-bg)] via-[var(--surface)] to-gold/15 p-2.5">
                            <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--gold-text)]">
                              {tile.badgeText || (post.city ? post.city : "Azantix")}
                            </span>
                            <p className="line-clamp-4 text-xs font-semibold leading-snug text-paper">
                              {tile.excerpt}
                            </p>
                            <span className="flex items-center gap-1 text-[10px] text-muted">
                              <Heart className="size-3" aria-hidden="true" />
                              {post.likeCount}
                            </span>
                          </div>
                        )}

                        {/* Subtle repost badge in top-right corner */}
                        {tile.isRepost && (
                          <span
                            title="Reposted"
                            className="absolute right-1.5 top-1.5 inline-flex size-6 items-center justify-center rounded-full bg-black/65 text-gold backdrop-blur-sm"
                          >
                            <Repeat2 className="size-3.5" aria-hidden="true" />
                          </span>
                        )}

                        {/* Subtle caption hover/bottom gradient on photo tiles */}
                        {tile.imageUrl && tile.excerpt && (
                          <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent px-2 pb-1.5 pt-6 opacity-90 sm:opacity-0 sm:transition-opacity sm:group-hover:opacity-100">
                            <p className="truncate text-[11px] font-medium text-white">{tile.excerpt}</p>
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: Shop / Storefront */}
          {currentTab === "shop" && (
            <div className="space-y-3 px-4 pt-4">
              {wall?.shops && wall.shops.length > 0 ? (
                wall.shops.map((shop) => {
                  const urgent = urgentBadgeText(shop);
                  return (
                    <Link
                      key={shop.id}
                      href={"/shops/" + encodeURIComponent(shop.slug)}
                      className="block rounded-2xl border border-line bg-[var(--card-bg)] p-4 transition-colors hover:border-gold"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <h3 className="text-base font-bold text-paper">{shop.name}</h3>
                            <span className="rounded-full bg-[var(--surface)] px-2 py-0.5 text-[11px] font-semibold text-[var(--gold-text)]">
                              {shopTypeLabel(shop.shopType)}
                            </span>
                            {urgent && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-gold/15 px-2 py-0.5 text-[11px] font-semibold text-[var(--gold-text)]">
                                <Flame className="size-3" aria-hidden="true" />
                                Urgent backup
                              </span>
                            )}
                          </div>
                          {shop.bio && <p className="mt-1.5 line-clamp-2 text-xs text-muted">{shop.bio}</p>}
                          <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-muted">
                            {shop.city && (
                              <span className="inline-flex items-center gap-1">
                                <MapPin className="size-3.5 text-[var(--gold-text)]" aria-hidden="true" />
                                {shop.city}
                              </span>
                            )}
                            {shop.ratingCount > 0 && (
                              <span className="inline-flex items-center gap-1 font-semibold text-paper">
                                <Star className="size-3.5 fill-gold text-gold" aria-hidden="true" />
                                {shop.ratingAvg.toFixed(1)} ({shop.ratingCount})
                              </span>
                            )}
                            {shop.minPriceCents != null && shop.minPriceCents > 0 && (
                              <span className="font-semibold text-[var(--gold-text)]">
                                From {formatZar(shop.minPriceCents)}
                              </span>
                            )}
                          </div>
                        </div>
                        <span className="shrink-0 text-xs font-semibold text-[var(--gold-text)]">
                          Open →
                        </span>
                      </div>
                    </Link>
                  );
                })
              ) : (
                <div className="rounded-2xl border border-line bg-[var(--card-bg)] p-6 text-center">
                  <Store className="mx-auto size-7 text-[var(--gold-text)]" aria-hidden="true" />
                  <p className="mt-2.5 text-sm font-semibold text-paper">
                    {profile.isSelf ? "Launch your Azantix Shop" : "No shop listed yet"}
                  </p>
                  <p className="mt-1 text-xs text-muted">
                    {profile.isSelf
                      ? "Sell food, catering, beauty, skills, or merch right from your profile."
                      : "@" + profile.handle + " hasn't opened a shop yet."}
                  </p>
                  {profile.isSelf && (
                    <Link
                      href="/shops/manage"
                      className="mt-3.5 inline-flex min-h-10 items-center rounded-xl bg-gold px-4 text-xs font-semibold text-ink hover:bg-gold-hover"
                    >
                      Open Shop Manager
                    </Link>
                  )}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: Events, Reposts & My Tickets */}
          {currentTab === "activity" && (
            <div className="space-y-4 px-4 pt-4">
              {profile.isSelf && (
                <Link
                  href="/tickets"
                  className="flex items-center justify-between gap-3 rounded-2xl border border-gold/40 bg-gold/10 p-4 transition-colors hover:border-gold"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex size-10 items-center justify-center rounded-xl bg-gold text-ink">
                      <Ticket className="size-5" aria-hidden="true" />
                    </div>
                    <div>
                      <p className="text-sm font-bold text-paper">My Tickets &amp; QR Passes</p>
                      <p className="text-xs text-muted">View upcoming tickets, offline QR passes &amp; transfers</p>
                    </div>
                  </div>
                  <ChevronRight className="size-4 text-[var(--gold-text)]" aria-hidden="true" />
                </Link>
              )}

              {wall?.events && wall.events.length > 0 && (
                <div className="space-y-2.5">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">
                    Hosted events
                  </h2>
                  {wall.events.map((ev) => (
                    <Link
                      key={ev.id}
                      href={"/events/" + encodeURIComponent(ev.slug)}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-[var(--card-bg)] p-4 transition-colors hover:border-gold"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-paper">{ev.title}</p>
                        <p className="mt-1 flex items-center gap-1.5 text-xs text-muted">
                          <Calendar className="size-3.5 text-[var(--gold-text)]" aria-hidden="true" />
                          <span>{ev.venueName} · {ev.city}</span>
                        </p>
                      </div>
                      <span className="shrink-0 text-xs font-semibold text-[var(--gold-text)]">Tickets →</span>
                    </Link>
                  ))}
                </div>
              )}

              {reposts.length > 0 && (
                <div className="space-y-3">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">
                    Reposts
                  </h2>
                  {reposts.map((post) => (
                    <WallPostCard
                      key={post.id}
                      post={post}
                      onLike={handleLike}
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
              )}

              {(!wall?.events || wall.events.length === 0) && reposts.length === 0 && !profile.isSelf && (
                <div className="rounded-2xl border border-line bg-[var(--card-bg)] p-6 text-center text-sm text-muted">
                  No hosted events or reposts yet.
                </div>
              )}
            </div>
          )}
        </section>
      ) : (
        <div className="mx-4 mt-6 rounded-2xl border border-line bg-[var(--card-bg)] p-6 text-center">
          <Lock className="mx-auto size-7 text-gold" aria-hidden="true" />
          <h2 className="mt-3 text-base font-semibold text-paper">This account is private</h2>
          <p className="mt-1 text-xs text-muted">
            {profile.followStatus === "PENDING"
              ? "Your follow request is waiting for approval."
              : "Follow this account to see their posts, shops, and event activity."}
          </p>
        </div>
      )}

      {/* Post Detail Modal when tapping any grid tile */}
      {selectedPost && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Post details"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-3 sm:items-center sm:p-4"
          onClick={() => setSelectedPost(null)}
        >
          <div
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-line bg-page p-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-2 flex items-center justify-between px-1">
              <p className="text-xs font-semibold uppercase tracking-wider text-[var(--gold-text)]">
                @{profile.handle} · Post
              </p>
              <button
                type="button"
                onClick={() => setSelectedPost(null)}
                aria-label="Close post"
                className="inline-flex size-8 items-center justify-center rounded-full bg-[var(--surface)] text-paper hover:border hover:border-gold"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>
            <WallPostCard
              post={selectedPost}
              onLike={handleLike}
              onRepost={(p) => {
                setSelectedPost(null);
                setRepostTarget({
                  kind: "post",
                  id: p.id,
                  title: p.authorName || "@" + (p.authorHandle || "member"),
                  subtitle: p.caption.slice(0, 120),
                });
              }}
              onShare={(p) => {
                setSelectedPost(null);
                setSharePost(p);
              }}
            />
          </div>
        </div>
      )}

      {/* Modals */}
      <CreateSheet open={createOpen} onClose={() => setCreateOpen(false)} />

      {profile.isSelf && (
        <EditProfileModal
          open={editOpen}
          onClose={() => setEditOpen(false)}
          profile={profile}
          onSaved={(updated) => setProfile(updated)}
        />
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
        roles={{
          canPostPersonal: true,
          canPostAsShop: myShops.length > 0,
          canPostAsOrganizer: viewerCanOrg,
        }}
        myShops={myShops}
        isPreview={isPreview}
        onReposted={(created) => {
          if (profile.isSelf && wall) {
            setWall({ ...wall, posts: prependUniquePost(wall.posts, created) });
          }
        }}
      />

      <ShareItemModal
        open={sharePost !== null}
        onClose={() => setSharePost(null)}
        title={sharePost?.authorName || "@" + profile.handle}
        text={sharePost?.caption?.slice(0, 140) || "Check out @" + profile.handle + " on Azantix"}
        url={"/u/" + encodeURIComponent(profile.handle)}
        isPreview={isPreview}
      />
    </div>
  );
}
