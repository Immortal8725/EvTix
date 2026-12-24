import { normalizeHandle } from "./social";
import type { SocialPost, UserWallResponse } from "./shops";

export const POST_CREATED_EVENT = "azantix:post-created";

/** Broadcast a newly created post so Home, /posts, and Profile walls update immediately without reload. */
export function emitPostCreated(post: SocialPost): void {
  if (typeof window === "undefined") return;
  try {
    window.dispatchEvent(new CustomEvent<SocialPost>(POST_CREATED_EVENT, { detail: post }));
  } catch {
    /* ignore environments without CustomEvent */
  }
}

/** Subscribe to instant post-creation broadcasts. Returns an unsubscribe cleanup function. */
export function subscribePostCreated(handler: (post: SocialPost) => void): () => void {
  if (typeof window === "undefined") return () => {};
  const listener = (ev: Event) => {
    const custom = ev as CustomEvent<SocialPost>;
    if (custom?.detail && typeof custom.detail.id === "string") {
      handler(custom.detail);
    }
  };
  window.addEventListener(POST_CREATED_EVENT, listener);
  return () => window.removeEventListener(POST_CREATED_EVENT, listener);
}

/** Prepend a newly published post while avoiding duplicates by post ID. */
export function prependUniquePost(existing: SocialPost[], created: SocialPost): SocialPost[] {
  if (!created?.id) return existing;
  return [created, ...existing.filter((p) => p.id !== created.id)];
}

/** Check whether a newly published post belongs on a specific user's profile wall. */
export function postBelongsToProfile(
  post: Pick<SocialPost, "authorUserId" | "authorHandle">,
  profile: { userId?: string | null; handle?: string | null },
): boolean {
  if (post.authorUserId && profile.userId && post.authorUserId === profile.userId) return true;
  if (post.authorHandle && profile.handle) {
    return normalizeHandle(post.authorHandle) === normalizeHandle(profile.handle);
  }
  return false;
}

export type ProfileGridTabId = "posts" | "shop" | "activity";

export type ProfileGridTab = {
  id: ProfileGridTabId;
  label: string;
  count: number;
};

/**
 * Build the clean Instagram-style 3-tab icon strip for a profile:
 * 1. Posts (3-column visual grid)
 * 2. Shop (shown when user has a shop or on own profile)
 * 3. Events / Reposts / Tickets
 */
export function buildProfileGridTabs(
  wall: Pick<UserWallResponse, "posts" | "shops" | "events" | "roles"> | null | undefined,
  opts: { isSelf?: boolean } = {},
): ProfileGridTab[] {
  const posts = wall?.posts ?? [];
  const shops = wall?.shops ?? [];
  const events = wall?.events ?? [];
  const repostCount = posts.filter((p) => !!(p.repostedPost || p.repostedShop || p.repostedEvent)).length;

  const tabs: ProfileGridTab[] = [
    { id: "posts", label: "Posts", count: posts.length },
  ];

  if (shops.length > 0 || opts.isSelf) {
    tabs.push({
      id: "shop",
      label: shops.length > 0 && shops.every((s) => s.shopType === "SERVICES") ? "Services" : "Shop",
      count: shops.length,
    });
  }

  tabs.push({
    id: "activity",
    label: opts.isSelf ? "Events & Tickets" : events.length > 0 ? "Events" : "Reposts",
    count: events.length + repostCount,
  });

  return tabs;
}

export type GridTileInfo = {
  kind: "photo" | "repost-photo" | "quote";
  imageUrl: string | null;
  isRepost: boolean;
  excerpt: string;
  badgeText: string | null;
};

/** Classify how a post renders inside the 3-column Instagram profile grid. */
export function classifyGridTile(post: SocialPost): GridTileInfo {
  const isRepost = !!(post.repostedPost || post.repostedShop || post.repostedEvent);
  const directImage = post.imageUrl?.trim() || null;
  const repostImage =
    post.repostedPost?.imageUrl?.trim() ||
    post.repostedShop?.coverUrl?.trim() ||
    post.repostedShop?.logoUrl?.trim() ||
    post.repostedEvent?.bannerImageUrl?.trim() ||
    null;

  const imageUrl = directImage || repostImage;
  const rawCaption =
    post.caption?.trim() ||
    post.repostedPost?.caption?.trim() ||
    post.repostedShop?.name?.trim() ||
    post.repostedEvent?.title?.trim() ||
    "";
  const excerpt = rawCaption.length > 90 ? rawCaption.slice(0, 87).trimEnd() + "…" : rawCaption;

  let badgeText: string | null = null;
  if (post.repostedEvent) badgeText = "Event";
  else if (post.repostedShop) badgeText = "Shop";
  else if (isRepost) badgeText = "Repost";
  else if (post.authorRoleBadge === "SHOP" || post.authorRoleBadge === "CATERING") badgeText = "Shop";
  else if (post.authorRoleBadge === "ORGANIZER") badgeText = "Organiser";

  if (imageUrl) {
    return {
      kind: isRepost ? "repost-photo" : "photo",
      imageUrl,
      isRepost,
      excerpt,
      badgeText,
    };
  }
  return {
    kind: "quote",
    imageUrl: null,
    isRepost,
    excerpt: excerpt || "Azantix post",
    badgeText,
  };
}

/** Extract clickable links from a profile bio without modifying unrelated bio text. */
export function extractBioLinks(bio: string | null | undefined): { text: string; links: { label: string; href: string }[] } {
  const raw = (bio || "").trim();
  if (!raw) return { text: "", links: [] };

  const urlRe = /\b((?:https?:\/\/)?(?:www\.)?(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}(?:\/[^\s,;)"]*)?)/gi;
  const links: { label: string; href: string }[] = [];
  const seen = new Set<string>();

  const cleaned = raw
    .replace(urlRe, (match) => {
      if (match.includes("@")) return match;
      const href = /^https?:\/\//i.test(match) ? match : "https://" + match;
      const label = match.replace(/^https?:\/\//i, "").replace(/\/+$/, "");
      if (!seen.has(href.toLowerCase())) {
        seen.add(href.toLowerCase());
        links.push({ label, href });
      }
      return "";
    })
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  return { text: cleaned, links };
}

/** Format compact social counts (0, 249, 1.2K, 12.4K). */
export function formatStatCount(n: number | null | undefined): string {
  const v = Math.max(0, Math.floor(Number(n) || 0));
  if (v >= 1_000_000) return (v / 1_000_000).toFixed(v >= 10_000_000 ? 0 : 1).replace(/\.0$/, "") + "M";
  if (v >= 10_000) return (v / 1_000).toFixed(0) + "K";
  if (v >= 1_000) return (v / 1_000).toFixed(1).replace(/\.0$/, "") + "K";
  return String(v);
}

/** Honest activity summary for the "Your dashboard" card — uses real API counts only. */
export function profileDashboardSummary(
  wall: Pick<UserWallResponse, "posts" | "shops" | "events"> | null | undefined,
): string {
  const postCount = wall?.posts?.length ?? 0;
  const shopCount = wall?.shops?.length ?? 0;
  const eventCount = wall?.events?.length ?? 0;
  const parts: string[] = [postCount + " " + (postCount === 1 ? "post" : "posts")];
  if (shopCount > 0) parts.push(shopCount + " " + (shopCount === 1 ? "shop" : "shops"));
  if (eventCount > 0) parts.push(eventCount + " " + (eventCount === 1 ? "event" : "events"));
  parts.push("Tickets, Shop Manager & insights");
  return parts.join(" · ");
}
