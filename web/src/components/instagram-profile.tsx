"use client";

import { InfiniteList } from "@/components/infinite-list";
import { AutoHideHeader } from "@/components/auto-hide-header";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  BadgeCheck,
  BarChart3,
  Briefcase,
  Calendar,
  Camera,
  Home,
  Image as ImageIcon,
  Loader2,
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
  Scissors,
  Ticket,
  UserPlus,
  X,
} from "lucide-react";
import { getToken, getUser, uploadWithProgress } from "@/lib/api";
import { ThoughtNoteModal } from "@/components/thought-note-modal";
import { openPostComposer, initialsFor } from "@/lib/post-composer";
import { PHOTO_UPLOAD_PATH, photoFileProblem, preparePhoto, takePickedFile } from "@/lib/photo-picker";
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
  updateMyProfile,
  type SocialProfile,
} from "@/lib/social";
import {
  fetchMyShops,
  fetchUserWall,
  formatZar,
  browseShops,
  PREVIEW_SAMPLE_WALL,
  shopTypeLabel,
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
  coverUrl: null,
  thoughtNote: "Drop a thought...",
  hometown: "Pretoria, South Africa",
  workTitle: "Founder at Kasi Flame Events",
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
  const [noteOpen, setNoteOpen] = useState(false);
  const [coverBusy, setCoverBusy] = useState(false);
  const [coverError, setCoverError] = useState("");
  const coverInputId = "az-profile-cover-input";
  const [coverPreparing, setCoverPreparing] = useState(false);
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

  async function handleCoverFile(file?: File) {
    if (!file || !profile?.isSelf) return;
    const problem = photoFileProblem(file);
    if (problem) {
      setCoverError(problem);
      return;
    }
    setCoverError("");
    setCoverBusy(true);
    setCoverPreparing(true);
    try {
      // Compress big phone camera shots under the 5 MB upload limit before sending.
      const ready = await preparePhoto(file);
      setCoverPreparing(false);
      const uploaded = await uploadWithProgress<{ url: string }>(PHOTO_UPLOAD_PATH, ready.blob, ready.name, () => {});
      const updated = await updateMyProfile({ coverUrl: uploaded.url });
      setProfile((prev) => (prev ? { ...prev, ...updated, isSelf: true } : updated));
    } catch (err) {
      setCoverError(err instanceof Error ? err.message : "Could not upload cover photo.");
    } finally {
      setCoverPreparing(false);
      setCoverBusy(false);
    }
  }

  // Reactions and comments are handled inside WallPostCard (optimistic update, rollback and
  // a visible error toast). Keep the grid list, reposts and the open post modal in sync.
  const handlePostChange = useCallback((postId: string, patch: Partial<SocialPost>) => {
    setWall((prev) =>
      prev ? { ...prev, posts: prev.posts.map((p) => (p.id === postId ? { ...p, ...patch } : p)) } : prev,
    );
    setSelectedPost((prev) => (prev && prev.id === postId ? { ...prev, ...patch } : prev));
  }, []);

  if (notFound) {
    return (
      <div className="mx-auto max-w-md space-y-4 px-4 py-12 text-center">
        <h1 className="font-display text-3xl text-paper">Profile not found</h1>
        <p className="text-sm text-muted">
          We couldn&apos;t find @{handle || "that handle"} on Azantix.
        </p>
        <Link
          href="/explore"
          className="inline-flex min-h-11 items-center rounded-xl bg-action px-5 text-sm font-semibold text-action-fg hover:bg-action-hover"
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


  return (
    <div className="mx-auto w-full max-w-xl pb-24">
      {/* Top Instagram-style Profile Header Bar */}
      <AutoHideHeader className="sticky top-0 z-30 flex items-center justify-between border-b border-line/70 bg-page/95 px-3 py-2.5 backdrop-blur">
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
                href="/services/manage"
                role="menuitem"
                onClick={() => setMenuOpen(false)}
                className="flex min-h-10 items-center gap-2.5 rounded-xl px-3 font-medium hover:bg-[var(--surface)]"
              >
                <Scissors className="size-4 text-[var(--gold-text)]" aria-hidden="true" />
                My Services
              </Link>
              <Link
                href="/shops/manage"
                role="menuitem"
                onClick={() => setMenuOpen(false)}
                className="flex min-h-10 items-center gap-2.5 rounded-xl px-3 font-medium hover:bg-[var(--surface)]"
              >
                <Store className="size-4 text-[var(--gold-text)]" aria-hidden="true" />
                My Shop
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
      </AutoHideHeader>

      {isPreview && (
        <div className="mx-4 mt-3 rounded-xl border border-gold/40 bg-gold/10 px-3.5 py-2 text-xs font-semibold text-[var(--gold-text)]">
          Preview sample mode — showcasing the Instagram-style Azantix Profile layout.
        </div>
      )}

      {/* Profile Cover + Overlapping Avatar + Thought Note + Centred Header */}
      <section aria-label="Profile header" className="pb-2">
        {/* Cover Banner */}
        <div className="relative h-40 w-full overflow-hidden border-b border-line/60 bg-gradient-to-br from-[#1b1710] via-[#2b2213] to-[#12100d] sm:h-48">
          {profile.coverUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={profile.coverUrl}
              alt=""
              className="size-full object-cover"
            />
          ) : (
            <div
              className="size-full opacity-95"
              style={{
                background:
                  "radial-gradient(circle at 20% 25%, rgba(212,175,55,0.32), transparent 55%), radial-gradient(circle at 82% 70%, rgba(212,175,55,0.18), transparent 50%), linear-gradient(135deg, #16130e 0%, #261e12 52%, #110f0c 100%)",
              }}
            />
          )}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-black/15" />

          {profile.isSelf && !isPreview && (
            <>
              <input
                id={coverInputId}
                type="file"
                accept="image/*"
                className="sr-only"
                tabIndex={-1}
                disabled={coverBusy}
                aria-label="Change cover photo"
                data-testid="profile-cover-input"
                onChange={(e) => {
                  void handleCoverFile(takePickedFile(e.currentTarget));
                }}
              />
              <label
                htmlFor={coverBusy ? undefined : coverInputId}
                role="button"
                tabIndex={coverBusy ? -1 : 0}
                aria-disabled={coverBusy || undefined}
                aria-label="Change cover photo"
                onKeyDown={(e) => {
                  if (coverBusy) return;
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    document.getElementById(coverInputId)?.click();
                  }
                }}
                className={"absolute bottom-3 right-3 inline-flex size-9 cursor-pointer items-center justify-center rounded-full border border-white/25 bg-black/65 text-white backdrop-blur transition-colors hover:border-gold hover:text-gold" + (coverBusy ? " pointer-events-none opacity-60" : "")}
              >
                {coverBusy ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Camera className="size-4" aria-hidden="true" />}
              </label>
            </>
          )}
        </div>

        <div className="px-4">
          {/* Overlapping Avatar + Floating Thought Note Bubble */}
          <div className="relative -mt-14 flex flex-col items-center">
            {(profile.isSelf || (profile.thoughtNote && profile.thoughtNote.trim())) && (
              <button
                type="button"
                disabled={!profile.isSelf}
                onClick={() => profile.isSelf && setNoteOpen(true)}
                className="relative z-20 -mb-2.5 max-w-[230px] truncate rounded-2xl border border-line bg-[var(--card-bg)] px-3.5 py-1.5 text-xs font-medium text-paper shadow-lg transition-colors hover:border-gold disabled:cursor-default disabled:hover:border-line"
              >
                {profile.thoughtNote && profile.thoughtNote.trim()
                  ? profile.thoughtNote
                  : "Drop a thought…"}
              </button>
            )}

            <div className="relative">
              <div className="rounded-full bg-gradient-to-tr from-gold via-[#f5d57a] to-gold/70 p-[3px] shadow-xl">
                <div className="rounded-full bg-page p-[3px]">
                  <SocialAvatar name={profile.displayName || profile.handle} src={profile.avatarUrl} size="lg" />
                </div>
              </div>
              {profile.isSelf && (
                <button
                  type="button"
                  onClick={() => setEditOpen(true)}
                  aria-label="Change profile photo"
                  className="absolute bottom-0 right-0 inline-flex size-7 items-center justify-center rounded-full border-2 border-page bg-[var(--surface)] text-paper shadow-md transition-colors hover:border-gold hover:text-gold"
                >
                  <Camera className="size-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          {coverBusy && (
            <p className="mt-2 text-center text-xs font-medium text-muted" role="status" aria-live="polite">
              {coverPreparing ? "Preparing photo…" : "Uploading cover photo…"}
            </p>
          )}
          {coverError && (
            <p className="mt-2 text-center text-xs font-medium text-rose-400" role="alert">{coverError}</p>
          )}

          {/* Centred Display Name, Role Badge, Stats & Bio */}
          <div className="mt-3 text-center">
            <div className="inline-flex items-center justify-center gap-1.5">
              <h2 className="text-2xl font-bold tracking-tight text-paper">
                {profile.displayName || "@" + profile.handle}
              </h2>
              {wall?.organizerEmblem && wall.organizerEmblem !== "NONE" ? (
                <OrganiserTierBadge tier={wall.organizerTier} compact />
              ) : wall?.roles?.canPostAsOrganizer ? (
                <BadgeCheck className="size-5 shrink-0 text-gold" aria-label="Verified organiser" />
              ) : null}
            </div>

            <p className="mt-0.5 text-xs font-medium text-muted">
              {wall?.roles?.canPostAsOrganizer
                ? "Verified Organiser"
                : wall?.shops && wall.shops.length > 0
                  ? shopTypeLabel(wall.shops[0].shopType)
                  : "Digital creator"}
              {" · @"}
              {profile.handle}
            </p>

            {/* Compact followers · following · posts */}
            <div className="mt-2.5 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-sm">
              <button
                type="button"
                disabled={!profile.canViewDetails}
                onClick={() => setListMode("followers")}
                className="transition-opacity hover:opacity-80 disabled:opacity-60"
              >
                <span className="font-bold text-paper">{formatStatCount(profile.followerCount)}</span>{" "}
                <span className="text-muted">followers</span>
              </button>
              <span className="text-muted/60" aria-hidden="true">·</span>
              <button
                type="button"
                disabled={!profile.canViewDetails}
                onClick={() => setListMode("following")}
                className="transition-opacity hover:opacity-80 disabled:opacity-60"
              >
                <span className="font-bold text-paper">{formatStatCount(profile.followingCount)}</span>{" "}
                <span className="text-muted">following</span>
              </button>
              <span className="text-muted/60" aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => setActiveTab("posts")}
                className="transition-opacity hover:opacity-80"
              >
                <span className="font-bold text-paper">{formatStatCount(posts.length)}</span>{" "}
                <span className="text-muted">posts</span>
              </button>
            </div>

            {cleanBio && (
              <p className="mx-auto mt-2.5 max-w-md whitespace-pre-line text-sm leading-snug text-paper/90">
                {cleanBio}
              </p>
            )}

            {profile.followsYou && !profile.isSelf && (
              <div className="mt-2">
                <span className="inline-flex items-center rounded-full bg-gold/15 px-2.5 py-0.5 text-[11px] font-semibold text-[var(--gold-text)]">
                  Follows you
                </span>
              </div>
            )}
          </div>

          {/* Action Button Row */}
        <div className="mt-3.5 flex items-center gap-2">
          {profile.isSelf ? (
            <>
              <Link
                href={isPreview ? "/dashboard?preview=sample" : "/dashboard"}
                className="inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-gold px-3 text-sm font-semibold text-ink transition-colors hover:bg-gold-hover"
              >
                <BarChart3 className="size-4" aria-hidden="true" />
                Dashboard
              </Link>
              <button
                type="button"
                onClick={() => setEditOpen(true)}
                className="inline-flex min-h-10 flex-1 items-center justify-center rounded-xl border border-line bg-[var(--surface)] px-3 text-sm font-semibold text-paper transition-colors hover:border-gold"
              >
                Edit profile
              </button>
              <button
                type="button"
                onClick={() => setShareOpen(true)}
                aria-label="Share profile"
                className="inline-flex min-h-10 shrink-0 items-center justify-center rounded-xl border border-line bg-[var(--surface)] px-3 text-sm font-semibold text-paper transition-colors hover:border-gold"
              >
                <Share2 className="size-4" aria-hidden="true" />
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
                      className="mt-2.5 inline-flex min-h-8 w-full items-center justify-center rounded-lg bg-action px-3 text-xs font-semibold text-action-fg hover:bg-action-hover"
                    >
                      {card.kind === "shop" ? "View shop" : "View"}
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      
          {/* At a glance info rows — shown when real fields are set */}
          {(profile.hometown || profile.workTitle || bioLinks.length > 0 || (wall?.shops && wall.shops.length > 0)) && (
            <div className="mt-4 rounded-2xl border border-line/80 bg-[var(--surface)]/70 p-3.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-muted">At a glance</h3>
                {profile.isSelf && (
                  <button
                    type="button"
                    onClick={() => setEditOpen(true)}
                    className="text-xs font-semibold text-[var(--gold-text)] hover:underline"
                  >
                    Edit
                  </button>
                )}
              </div>
              <ul className="mt-2.5 space-y-2 text-sm text-paper">
                {profile.workTitle && (
                  <li className="flex items-center gap-2.5">
                    <Briefcase className="size-4 shrink-0 text-[var(--gold-text)]" aria-hidden="true" />
                    <span className="truncate">{profile.workTitle}</span>
                  </li>
                )}
                {profile.hometown && (
                  <li className="flex items-center gap-2.5">
                    <Home className="size-4 shrink-0 text-[var(--gold-text)]" aria-hidden="true" />
                    <span className="truncate">From <strong className="font-semibold">{profile.hometown}</strong></span>
                  </li>
                )}
                {wall?.shops && wall.shops.length > 0 && (
                  <li className="flex items-center gap-2.5">
                    <Store className="size-4 shrink-0 text-[var(--gold-text)]" aria-hidden="true" />
                    <Link
                      href={"/shops/" + encodeURIComponent(wall.shops[0].slug)}
                      className="truncate font-medium text-[var(--gold-text)] hover:underline"
                    >
                      {wall.shops[0].name}
                    </Link>
                  </li>
                )}
                {bioLinks.map((link) => (
                  <li key={link.href} className="flex items-center gap-2.5">
                    <Link2 className="size-4 shrink-0 text-[var(--gold-text)]" aria-hidden="true" />
                    <a
                      href={link.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="truncate font-medium text-[var(--gold-text)] hover:underline"
                    >
                      {link.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Inline "What's on your mind?" posting bar on own profile */}
          {profile.isSelf && (
            <div className="mt-3.5 flex items-center gap-2.5 rounded-2xl border border-line bg-[var(--surface)] px-3 py-2.5">
              <div className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-full border border-gold/40 bg-gold/15 text-xs font-bold text-[var(--gold-text)]">
                {profile.avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={profile.avatarUrl} alt="" className="size-full object-cover" />
                ) : (
                  initialsFor(profile.displayName || profile.handle)
                )}
              </div>
              <button
                type="button"
                onClick={() => openPostComposer({ intent: "write" })}
                className="flex min-h-9 min-w-0 flex-1 items-center rounded-full border border-line bg-page px-3.5 text-left text-sm text-muted transition-colors hover:border-gold"
              >
                What&apos;s on your mind?
              </button>
              <button
                type="button"
                onClick={() => openPostComposer({ intent: "gallery" })}
                aria-label="Add a photo to a new post"
                className="inline-flex size-9 shrink-0 items-center justify-center rounded-full text-emerald-500 transition-colors hover:bg-page"
              >
                <ImageIcon className="size-5" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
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
                      className="mt-4 inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-action px-4 text-sm font-semibold text-action-fg hover:bg-action-hover"
                    >
                      <Plus className="size-4" aria-hidden="true" />
                      Create post
                    </button>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-0.5 sm:gap-1">
                  <InfiniteList pageSize={12}>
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
                  </InfiniteList>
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
                    {profile.isSelf ? "Start selling on Azantix" : "No shop or services listed yet"}
                  </p>
                  <p className="mt-1 text-xs text-muted">
                    {profile.isSelf
                      ? "Offer a service, or open a shop for food, catering, fashion or merch, right from your profile."
                      : "@" + profile.handle + " hasn't opened a shop yet."}
                  </p>
                  {profile.isSelf && (
                    <div className="mt-3.5 flex flex-wrap justify-center gap-2">
                      <Link
                        href="/services/manage"
                        className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-action px-4 text-xs font-semibold text-action-fg hover:bg-action-hover"
                      >
                        <Scissors className="size-3.5" aria-hidden="true" />
                        My Services
                      </Link>
                      <Link
                        href="/shops/manage"
                        className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-gold/50 bg-gold/10 px-4 text-xs font-semibold text-[var(--gold-text)] hover:bg-gold/20"
                      >
                        <Store className="size-3.5" aria-hidden="true" />
                        My Shop
                      </Link>
                    </div>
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
                    <div className="flex size-10 items-center justify-center rounded-xl bg-action text-action-fg">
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
                  <InfiniteList>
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
                  </InfiniteList>
                </div>
              )}

              {reposts.length > 0 && (
                <div className="space-y-3">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">
                    Reposts
                  </h2>
                  <InfiniteList>
                    {reposts.map((post) => (
                    <WallPostCard
                      key={post.id}
                      post={post}
                      onPostChange={handlePostChange}
                      preview={isPreview}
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
              onPostChange={handlePostChange}
                      preview={isPreview}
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
        <>
        <ThoughtNoteModal
        open={noteOpen}
        initialNote={profile.thoughtNote}
        previewOnly={isPreview}
        onClose={() => setNoteOpen(false)}
        onSaved={(thoughtNote, thoughtUpdatedAt) =>
          setProfile((prev) => (prev ? { ...prev, thoughtNote, thoughtUpdatedAt } : prev))
        }
      />

      <EditProfileModal
          open={editOpen}
          onClose={() => setEditOpen(false)}
          profile={profile}
          onSaved={(updated) => setProfile(updated)}
        />
        </>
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
