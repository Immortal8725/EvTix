import { api, ApiError, DEVICE } from "./api";
import {
  rankLocally,
  type FeedMode,
  type FeedbackAction,
  type FeedInteractionAction,
  type FeedTargetType,
  type RankedFeedResponse,
  type RankedPost,
} from "./feed-algorithm";

export type ShopType = "FOOD_MENU" | "CATERING" | "SERVICES" | "PRODUCTS";
export type PricingUnit = "PER_ITEM" | "PER_PERSON" | "PER_PLATTER" | "PER_SESSION" | "STARTING_FROM";
export type RoleBadge = "SHOP" | "CATERING" | "SERVICES" | "ORGANIZER" | "MEMBER";
export type PostAsRole = "PERSONAL" | "SHOP" | "ORGANIZER";

export type RepostedPostPreview = {
  id: string;
  authorHandle?: string | null;
  authorName?: string | null;
  authorAvatarUrl?: string | null;
  authorRoleBadge: RoleBadge;
  audience?: string | null;
  citySource?: string | null;
  taggedVenue?: { id: string; name: string; slug: string; city?: string | null } | null;
  caption: string;
  imageUrl?: string | null;
  city: string;
  createdAt?: string;
};

export type RepostedShopPreview = {
  id: string;
  slug: string;
  name: string;
  shopType: ShopType;
  city: string;
  coverUrl?: string | null;
  logoUrl?: string | null;
  ratingAvg: number;
  ratingCount: number;
  urgentAvailable: boolean;
};

export type RepostedEventPreview = {
  id: string;
  slug: string;
  title: string;
  category: string;
  city: string;
  venueName: string;
  startDateTime: string;
  bannerImageUrl?: string | null;
};

export type WallEventSummary = {
  id: string;
  slug: string;
  title: string;
  category: string;
  city: string;
  venueName: string;
  startDateTime: string;
  bannerImageUrl?: string | null;
  status?: string;
};

export type WallRoles = {
  canPostPersonal: boolean;
  canPostAsShop: boolean;
  canPostAsOrganizer: boolean;
};

export type UserWallResponse = {
  handle: string;
  userId: string;
  posts: SocialPost[];
  shops: ShopSummary[];
  organizerTier: string;
  organizerEmblem: string;
  events: WallEventSummary[];
  roles: WallRoles;
  isPreviewSample?: boolean;
};

export type ShopAddon = {
  name: string;
  priceCents: number;
};

export type ShopItem = {
  id: string;
  shopId: string;
  category: string;
  name: string;
  description: string;
  priceCents: number;
  pricingUnit: PricingUnit;
  durationMinutes?: number | null;
  photoUrl?: string | null;
  addons: ShopAddon[];
  available: boolean;
  sortOrder: number;
  createdAt?: string;
};

export type ShopRating = {
  id: string;
  shopId: string;
  userId: string;
  stars: number;
  comment: string;
  onTimeVerified: boolean;
  /** Optional photo attached to the review (uploaded /api/v1/media/... path or https:// link). */
  photoUrl?: string | null;
  reviewerHandle?: string | null;
  reviewerName?: string | null;
  reviewerAvatarUrl?: string | null;
  createdAt?: string;
  updatedAt?: string;
};

export type ShopSummary = {
  id: string;
  ownerUserId: string;
  ownerHandle?: string | null;
  ownerName?: string | null;
  slug: string;
  name: string;
  shopType: ShopType;
  bio: string;
  logoUrl?: string | null;
  coverUrl?: string | null;
  city: string;
  serviceAreas: string;
  whatsappOrPhone?: string | null;
  active: boolean;
  minGuests?: number | null;
  maxGuests?: number | null;
  leadTimeHours?: number | null;
  urgentAvailable: boolean;
  urgentMaxGuests?: number | null;
  urgentLeadTimeHours?: number | null;
  urgentMatch?: boolean;
  ratingAvg: number;
  ratingCount: number;
  minPriceCents?: number | null;
  itemCount?: number;
  items?: ShopItem[];
  isPreviewSample?: boolean;
  /** How many people saved this Service/Shop to their shortlist. */
  saveCount?: number;
  /** Whether the signed-in viewer saved it (omitted for signed-out visitors). */
  savedByMe?: boolean;
  /** Sector chosen by the owner (V82); null when placed automatically. */
  sector?: string | null;
  subCategory?: string | null;
  /** Sector used for browsing: the stored choice or the automatic placement. */
  effectiveSector?: string | null;
  effectiveSubCategory?: string | null;
  /** Optional GPS pin and Google Maps share link (V83). */
  latitude?: number | null;
  longitude?: number | null;
  mapsUrl?: string | null;
  /** Admin-controlled Verified badge (V85). */
  isVerified?: boolean;
  verifiedAt?: string | null;
};

export type PostReactionEmoji = "HEART" | "FIRE" | "CLAP" | "LAUGH" | "HYPE";

export type ReactionCounts = Record<PostReactionEmoji, number>;

export type SocialPostComment = {
  id: string;
  postId: string;
  authorUserId: string;
  handle?: string | null;
  name?: string | null;
  avatarUrl?: string | null;
  roleBadge?: RoleBadge | string | null;
  body: string;
  createdAt?: string | null;
  canDelete?: boolean;
};

export type PostReactionResponse = {
  postId: string;
  myReaction: PostReactionEmoji | null;
  reactionCounts: ReactionCounts;
  totalReactions: number;
  liked: boolean;
  likeCount: number;
};

export type SocialPost = {
  id: string;
  authorUserId: string;
  authorHandle?: string | null;
  authorName?: string | null;
  authorAvatarUrl?: string | null;
  authorRoleBadge: RoleBadge;
  audience?: string | null;
  organizerTier?: string | null;
  organizerEmblem?: string | null;
  shopId?: string | null;
  shopSlug?: string | null;
  shopName?: string | null;
  shopType?: ShopType | null;
  caption: string;
  imageUrl?: string | null;
  /** Short video on a regular post (up to 60 seconds, API V77). */
  videoUrl?: string | null;
  videoDurationSec?: number | null;
  city: string;
  likeCount: number;
  likedByMe: boolean;
  myReaction?: PostReactionEmoji | null;
  reactionCounts?: ReactionCounts;
  totalReactions?: number;
  commentCount?: number;
  repostCount?: number;
  repostedPost?: RepostedPostPreview | null;
  repostedShop?: RepostedShopPreview | null;
  repostedEvent?: RepostedEventPreview | null;
  /** Optional New post composer metadata (API V74). Missing on older API responses. */
  feeling?: string | null;
  taggedHandles?: string[] | null;
  backgroundStyle?: string | null;
  linkedEvent?: RepostedEventPreview | null;
  createdAt?: string;
  isPreviewSample?: boolean;
};

export type ShopDetailResponse = {
  shop: ShopSummary;
  isOwner: boolean;
  items: ShopItem[];
  ratings: ShopRating[];
  posts: SocialPost[];
};

export function formatZar(cents: number | null | undefined): string {
  if (cents == null || Number.isNaN(cents)) return "R0";
  const rands = cents / 100;
  return Number.isInteger(rands) ? "R" + rands.toLocaleString("en-ZA") : "R" + rands.toFixed(2);
}

export function pricingUnitLabel(unit: PricingUnit | string): string {
  switch (unit) {
    case "PER_PERSON":
      return "/ person";
    case "PER_PLATTER":
      return "/ platter";
    case "PER_SESSION":
      return "/ session";
    case "STARTING_FROM":
      return "starting from";
    default:
      return "/ item";
  }
}

export function shopTypeLabel(type: ShopType | string): string {
  switch (type) {
    case "CATERING":
      return "Catering";
    case "FOOD_MENU":
      return "Food & Menu";
    case "SERVICES":
      return "Services & Skills";
    case "PRODUCTS":
      return "Products";
    default:
      return type;
  }
}

export function roleBadgeMeta(badge: RoleBadge | string): { label: string; tone: "gold" | "muted" } {
  switch (badge) {
    case "ORGANIZER":
      return { label: "Organiser", tone: "gold" };
    case "CATERING":
      return { label: "Catering", tone: "gold" };
    case "SERVICES":
      return { label: "Service", tone: "gold" };
    case "SHOP":
      return { label: "Shop", tone: "gold" };
    default:
      return { label: "Member", tone: "muted" };
  }
}

export function calculateItemTotalCents(
  basePriceCents: number,
  selectedAddons: ShopAddon[],
  quantity = 1,
): number {
  const safeBase = Math.max(0, Math.round(basePriceCents || 0));
  const safeQty = Math.max(1, Math.round(quantity || 1));
  const addonSum = (selectedAddons || []).reduce((acc, a) => acc + Math.max(0, Math.round(a.priceCents || 0)), 0);
  return (safeBase + addonSum) * safeQty;
}

export function matchesUrgentCatering(
  shop: Pick<ShopSummary, "maxGuests" | "leadTimeHours" | "urgentAvailable" | "urgentMaxGuests" | "urgentLeadTimeHours">,
  guests?: number | null,
  neededWithinHours?: number | null,
  urgentOnly = false,
): boolean {
  const urgentCapable =
    !!shop.urgentAvailable &&
    (neededWithinHours == null || (shop.urgentLeadTimeHours != null && shop.urgentLeadTimeHours <= neededWithinHours)) &&
    (guests == null || (shop.urgentMaxGuests != null && shop.urgentMaxGuests >= guests));

  if (urgentOnly) return urgentCapable;
  if (neededWithinHours != null) {
    const normalCapable =
      shop.leadTimeHours != null &&
      shop.leadTimeHours <= neededWithinHours &&
      (guests == null || (shop.maxGuests != null && shop.maxGuests >= guests));
    return urgentCapable || normalCapable;
  }
  if (guests != null) {
    const normalGuests = shop.maxGuests != null && shop.maxGuests >= guests;
    return urgentCapable || normalGuests;
  }
  return true;
}

export function urgentBadgeText(
  shop: Pick<ShopSummary, "urgentAvailable" | "urgentMaxGuests" | "urgentLeadTimeHours">,
): string | null {
  if (!shop.urgentAvailable || !shop.urgentLeadTimeHours) return null;
  if (shop.urgentMaxGuests) {
    return `Urgent ready · Up to ${shop.urgentMaxGuests} guests in ${shop.urgentLeadTimeHours}h`;
  }
  return `Urgent ready · ${shop.urgentLeadTimeHours}h turnaround`;
}

export function buildWhatsAppInquiryUrl(phone: string | null | undefined, text: string): string | null {
  if (!phone) return null;
  let digits = phone.replace(/\D+/g, "");
  if (!digits) return null;
  if (digits.startsWith("0") && digits.length === 10) {
    digits = "27" + digits.slice(1);
  }
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

export type BrowseShopsParams = {
  type?: ShopType | "ALL";
  city?: string;
  q?: string;
  guests?: number | null;
  neededWithinHours?: number | null;
  urgentOnly?: boolean;
};

export async function browseShops(params: BrowseShopsParams = {}): Promise<{ shops: ShopSummary[]; total: number }> {
  const sp = new URLSearchParams();
  if (params.type && params.type !== "ALL") sp.set("type", params.type);
  if (params.city?.trim()) sp.set("city", params.city.trim());
  if (params.q?.trim()) sp.set("q", params.q.trim());
  if (params.guests && params.guests > 0) sp.set("guests", String(params.guests));
  if (params.neededWithinHours && params.neededWithinHours > 0) sp.set("neededWithinHours", String(params.neededWithinHours));
  if (params.urgentOnly) sp.set("urgentOnly", "true");
  const qs = sp.toString();
  return api<{ shops: ShopSummary[]; total: number }>(`/api/v1/shops${qs ? "?" + qs : ""}`);
}

export async function fetchShopDetail(slug: string): Promise<ShopDetailResponse> {
  return api<ShopDetailResponse>(`/api/v1/shops/${encodeURIComponent(slug)}`);
}

export async function fetchMyShops(): Promise<{ shops: ShopSummary[]; hasShop: boolean }> {
  return api<{ shops: ShopSummary[]; hasShop: boolean }>("/api/v1/shops/me");
}

export async function createShop(payload: Record<string, unknown>): Promise<ShopSummary> {
  return api<ShopSummary>("/api/v1/shops", { method: "POST", body: JSON.stringify(payload) });
}

export async function updateShop(id: string, payload: Record<string, unknown>): Promise<ShopSummary> {
  return api<ShopSummary>(`/api/v1/shops/${encodeURIComponent(id)}`, { method: "PUT", body: JSON.stringify(payload) });
}

export async function addShopItem(shopId: string, payload: Record<string, unknown>): Promise<ShopItem> {
  return api<ShopItem>(`/api/v1/shops/${encodeURIComponent(shopId)}/items`, { method: "POST", body: JSON.stringify(payload) });
}

export async function deleteShopItem(shopId: string, itemId: string): Promise<{ deleted: boolean }> {
  return api<{ deleted: boolean }>(`/api/v1/shops/${encodeURIComponent(shopId)}/items/${encodeURIComponent(itemId)}`, { method: "DELETE" });
}

export async function rateShop(
  shopId: string,
  payload: { stars: number; comment: string; onTimeVerified: boolean; photoUrl?: string | null },
): Promise<{ shopId: string; ratingAvg: number; ratingCount: number; ratings: ShopRating[] }> {
  return api(`/api/v1/shops/${encodeURIComponent(shopId)}/ratings`, { method: "POST", body: JSON.stringify(payload) });
}

export type ShopSaveResult = { shopId: string; saved: boolean; saveCount: number };

/** Saves or unsaves a Service/Shop in the signed-in user's shortlist. */
export async function toggleShopSave(shopId: string): Promise<ShopSaveResult> {
  return api<ShopSaveResult>(`/api/v1/shops/${encodeURIComponent(shopId)}/save`, { method: "POST" });
}

/** The signed-in user's saved Services & Shops, newest saved first. */
export async function fetchSavedShops(): Promise<{ shops: ShopSummary[]; total: number }> {
  return api<{ shops: ShopSummary[]; total: number }>("/api/v1/shops/saved");
}

/** Applies a save toggle result to a list of shop summaries (pure, used by the UI and tests). */
export function applySaveResult<T extends Pick<ShopSummary, "id" | "savedByMe" | "saveCount">>(
  list: readonly T[],
  result: Pick<ShopSaveResult, "shopId" | "saved" | "saveCount">,
): T[] {
  return list.map((s) => (s.id === result.shopId ? { ...s, savedByMe: result.saved, saveCount: result.saveCount } : s));
}

/** Keeps only saved entries (pure helper for the "Saved" filter pill). */
export function onlySavedShops<T extends Pick<ShopSummary, "savedByMe">>(list: readonly T[]): T[] {
  return list.filter((s) => s.savedByMe === true);
}

/** Client-side check mirroring the API: a review photo is blank, an uploaded /api/v1/media/... path, or an https:// link. */
export function isSafeReviewPhotoUrl(url: string | null | undefined): boolean {
  if (url == null || url.trim() === "") return true;
  const s = url.trim();
  if (/[\s"'<>\\]/.test(s) || s.includes("..")) return false;
  if (s.startsWith("/api/v1/media/") && s.length > "/api/v1/media/".length) return true;
  return /^https:\/\/[a-z0-9.-]+(:\d{1,5})?([/?#]|$)/i.test(s);
}

export async function listSocialPosts(params: { city?: string; shopId?: string; role?: string } = {}): Promise<{ posts: SocialPost[]; total: number }> {
  const sp = new URLSearchParams();
  if (params.city?.trim()) sp.set("city", params.city.trim());
  if (params.shopId) sp.set("shopId", params.shopId);
  if (params.role && params.role !== "ALL") sp.set("role", params.role);
  const qs = sp.toString();
  return api<{ posts: SocialPost[]; total: number }>(`/api/v1/posts${qs ? "?" + qs : ""}`);
}

export async function createSocialPost(payload: {
  shopId?: string | null;
  caption: string;
  imageUrl?: string | null;
  videoUrl?: string | null;
  videoDurationSec?: number | null;
  city?: string;
  postAs?: PostAsRole;
  feeling?: string | null;
  taggedHandles?: string[] | null;
  backgroundStyle?: string | null;
  eventId?: string | null;
  audience?: string | null;
  audienceUserIds?: string[] | null;
}): Promise<SocialPost> {
  return api<SocialPost>("/api/v1/posts", { method: "POST", body: JSON.stringify(payload) });
}

export type RepostPayload = {
  postId?: string;
  shopId?: string;
  eventId?: string;
  caption?: string;
  postAs?: PostAsRole;
  asShopId?: string | null;
};

export function buildRepostPayload(input: RepostPayload): RepostPayload {
  const quote = (input.caption ?? "").trim().slice(0, 500);
  const postAs: PostAsRole = input.postAs ?? "PERSONAL";
  const out: RepostPayload = { caption: quote, postAs };
  if (input.postId) out.postId = input.postId;
  else if (input.shopId) out.shopId = input.shopId;
  else if (input.eventId) out.eventId = input.eventId;
  if (postAs === "SHOP" && input.asShopId) out.asShopId = input.asShopId;
  return out;
}

export async function repostToWall(payload: RepostPayload): Promise<SocialPost> {
  const clean = buildRepostPayload(payload);
  if (clean.postId) {
    return api<SocialPost>(`/api/v1/posts/${encodeURIComponent(clean.postId)}/repost`, {
      method: "POST",
      body: JSON.stringify(clean),
    });
  }
  return api<SocialPost>("/api/v1/posts/repost", { method: "POST", body: JSON.stringify(clean) });
}

export async function fetchUserWall(handle: string): Promise<UserWallResponse> {
  const clean = handle.trim().replace(/^@/, "").toLowerCase();
  return api<UserWallResponse>(`/api/v1/users/${encodeURIComponent(clean)}/wall`);
}

export function availablePostAsOptions(
  roles: Partial<WallRoles> | null | undefined,
  shops: Pick<ShopSummary, "id" | "name" | "shopType">[] = [],
): { value: PostAsRole; label: string; hint: string }[] {
  const opts: { value: PostAsRole; label: string; hint: string }[] = [
    { value: "PERSONAL", label: "Personal", hint: "Posts as Member" },
  ];
  if (roles?.canPostAsShop || shops.length > 0) {
    const first = shops[0];
    const hint = first ? `Posts as ${first.name}` : "Posts with Shop badge";
    opts.push({ value: "SHOP", label: "Shop", hint });
  }
  if (roles?.canPostAsOrganizer) {
    opts.push({ value: "ORGANIZER", label: "Organiser", hint: "Shows Organiser badge & tier emblem" });
  }
  return opts;
}

export type AdaptiveProfileTab = {
  id: "wall" | "shop" | "events";
  label: string;
  count?: number;
};

export function adaptiveProfileTabs(
  wall: Pick<UserWallResponse, "posts" | "shops" | "events" | "roles"> | null | undefined,
): AdaptiveProfileTab[] {
  const tabs: AdaptiveProfileTab[] = [
    { id: "wall", label: "Wall", count: wall?.posts?.length ?? 0 },
  ];
  if (wall && wall.shops && wall.shops.length > 0) {
    const allServices = wall.shops.every((s) => s.shopType === "SERVICES");
    tabs.push({
      id: "shop",
      label: allServices ? "Services" : "Shop / Menu",
      count: wall.shops.length,
    });
  }
  if (wall && ((wall.events && wall.events.length > 0) || wall.roles?.canPostAsOrganizer)) {
    tabs.push({
      id: "events",
      label: "Events",
      count: wall.events?.length ?? 0,
    });
  }
  return tabs;
}

export async function togglePostLike(postId: string): Promise<{ postId: string; liked: boolean; likeCount: number }> {
  return api(`/api/v1/posts/${encodeURIComponent(postId)}/like`, { method: "POST" });
}

/** Adds, switches or removes (same emoji again) the signed-in member's reaction on a post. */
export async function reactToSocialPost(postId: string, emoji: PostReactionEmoji): Promise<PostReactionResponse> {
  return api(`/api/v1/posts/${encodeURIComponent(postId)}/react`, {
    method: "POST",
    body: JSON.stringify({ emoji }),
  });
}

export async function listPostComments(
  postId: string,
): Promise<{ postId: string; comments: SocialPostComment[]; total: number; commentCount: number }> {
  return api(`/api/v1/posts/${encodeURIComponent(postId)}/comments`);
}

export async function createPostComment(
  postId: string,
  body: string,
): Promise<{ comment: SocialPostComment; commentCount: number }> {
  return api(`/api/v1/posts/${encodeURIComponent(postId)}/comments`, {
    method: "POST",
    body: JSON.stringify({ body }),
  });
}

export async function deletePostComment(
  postId: string,
  commentId: string,
): Promise<{ deleted: boolean; commentCount: number }> {
  return api(`/api/v1/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(commentId)}`, {
    method: "DELETE",
  });
}

// ---- For You / Following feed algorithm (V73) ----

export async function fetchRankedFeed(params: {
  mode?: FeedMode;
  city?: string;
  role?: string;
  limit?: number;
  scope?: "local" | "everywhere";
  lat?: number;
  lng?: number;
  radiusKm?: number;
} = {}): Promise<RankedFeedResponse & { scope?: "local" | "everywhere"; radiusKm?: number }> {
  const mode: FeedMode = params.mode === "following" ? "following" : "for_you";
  const sp = new URLSearchParams();
  sp.set("all", "true");
  sp.set("mode", mode);
  if (params.city?.trim()) sp.set("city", params.city.trim());
  if (params.role && params.role !== "ALL") sp.set("role", params.role);
  if (params.limit) sp.set("limit", String(params.limit));
  if (params.scope) sp.set("scope", params.scope);
  if (params.scope === "local" && params.lat != null && params.lng != null && params.radiusKm != null) {
    sp.set("lat", (Math.round(params.lat * 100) / 100).toFixed(2));
    sp.set("lng", (Math.round(params.lng * 100) / 100).toFixed(2));
    sp.set("radiusKm", String(params.radiusKm));
  }
  try {
    const res = await api<RankedFeedResponse & { scope?: "local" | "everywhere"; radiusKm?: number }>("/api/v1/posts/feed?" + sp.toString());
    return {
      mode: res.mode || mode,
      total: res.total ?? (res.posts || []).length,
      followingCount: res.followingCount ?? 0,
      city: res.city ?? null,
      scope: res.scope,
      radiusKm: res.radiusKm,
      posts: res.posts || [],
    };
  } catch (err) {
    // Older API without V73 (404) or a temporary failure: fall back to the plain newest-first list.
    if (err instanceof ApiError && err.status === 401) throw err;
    const plain = await listSocialPosts({ role: params.role, city: mode === "for_you" ? undefined : undefined });
    let posts: RankedPost[] = plain.posts || [];
    if (mode === "following") {
      posts = [];
    } else {
      posts = rankLocally(posts, params.city || "");
    }
    if (params.limit) posts = posts.slice(0, params.limit);
    return { mode, total: posts.length, followingCount: 0, city: params.city || null, posts, fallback: true };
  }
}

export async function sendPostFeedback(
  postId: string,
  action: FeedbackAction,
): Promise<{ postId: string; action: FeedbackAction; hiddenPost?: boolean; mutedAuthor?: boolean }> {
  return api(`/api/v1/posts/${encodeURIComponent(postId)}/feedback`, {
    method: "POST",
    body: JSON.stringify({ action }),
  });
}

/** Fire-and-forget interaction log (views, opens, clicks, shares). Never throws. */
export function logFeedInteraction(input: {
  targetType: FeedTargetType;
  targetId: string;
  action: FeedInteractionAction;
  city?: string;
}): void {
  if (typeof window === "undefined") return;
  if (!/^[0-9a-f-]{36}$/i.test(input.targetId)) return;
  let visitorKey: string | null = null;
  try {
    visitorKey = localStorage.getItem(DEVICE);
  } catch {
    visitorKey = null;
  }
  api("/api/v1/feed/interactions", {
    method: "POST",
    keepalive: true,
    body: JSON.stringify({ ...input, visitorKey }),
  }).catch(() => {});
}

/**
 * Preview-only sample records used exclusively when ?preview=sample is explicitly requested
 * for local design verification before V69 is live on production. Never shown by default.
 */
export const PREVIEW_SAMPLE_SHOPS: ShopSummary[] = [
  {
    id: "preview-cater-1",
    ownerUserId: "preview-u1",
    ownerHandle: "kasi_flame_catering",
    ownerName: "Preview sample · Kasi Flame Catering",
    slug: "preview-kasi-flame-catering",
    name: "Kasi Flame Rapid Catering",
    shopType: "CATERING",
    bio: "Preview sample — High-capacity event catering across Pretoria, Centurion & Midrand with emergency backup kitchen readiness.",
    city: "Pretoria",
    serviceAreas: "Hatfield, Sunnyside, Menlyn, Centurion, Midrand",
    whatsappOrPhone: "0820000000",
    active: true,
    minGuests: 30,
    maxGuests: 600,
    leadTimeHours: 24,
    urgentAvailable: true,
    urgentMaxGuests: 350,
    urgentLeadTimeHours: 3,
    urgentMatch: true,
    ratingAvg: 4.9,
    ratingCount: 48,
    minPriceCents: 11500,
    itemCount: 6,
    isPreviewSample: true,
  },
  {
    id: "preview-food-1",
    ownerUserId: "preview-u2",
    ownerHandle: "mamas_kota_grill",
    ownerName: "Preview sample · Mama's Kota & Grill",
    slug: "preview-mamas-kota-grill",
    name: "Mama's Kota & Shisanyama",
    shopType: "FOOD_MENU",
    bio: "Preview sample — Fresh flame-grilled platters, loaded kotas, and customisable extras for pickup or event drop-off.",
    city: "Pretoria",
    serviceAreas: "Arcadia, Hatfield, Brooklyn",
    whatsappOrPhone: "0820000001",
    active: true,
    minGuests: 10,
    maxGuests: 120,
    leadTimeHours: 4,
    urgentAvailable: true,
    urgentMaxGuests: 80,
    urgentLeadTimeHours: 2,
    urgentMatch: false,
    ratingAvg: 4.8,
    ratingCount: 31,
    minPriceCents: 6500,
    itemCount: 8,
    isPreviewSample: true,
  },
  {
    id: "preview-service-1",
    ownerUserId: "preview-u3",
    ownerHandle: "crown_fades_studio",
    ownerName: "Preview sample · Crown Fades & Grooming",
    slug: "preview-crown-fades-studio",
    name: "Crown Fades & Salon Studio",
    shopType: "SERVICES",
    bio: "Preview sample — Skin fades, beard sculpting, braids, and mobile house calls with clear tiered pricing.",
    city: "Johannesburg",
    serviceAreas: "Braamfontein, Rosebank, Sandton, Midrand",
    whatsappOrPhone: "0820000002",
    active: true,
    urgentAvailable: false,
    ratingAvg: 4.95,
    ratingCount: 64,
    minPriceCents: 8000,
    itemCount: 7,
    isPreviewSample: true,
  },
  {
    id: "preview-service-2",
    ownerUserId: "preview-u4",
    ownerHandle: "stitch_by_naledi",
    ownerName: "Preview sample · Stitch by Naledi",
    slug: "preview-stitch-by-naledi",
    name: "Stitch by Naledi Tailoring",
    shopType: "SERVICES",
    bio: "Preview sample — Custom event outfits, matric dance alterations, and express hemming with transparent per-garment pricing.",
    city: "Pretoria",
    serviceAreas: "Menlyn, Lynnwood, Centurion",
    whatsappOrPhone: "0820000003",
    active: true,
    urgentAvailable: false,
    ratingAvg: 4.85,
    ratingCount: 27,
    minPriceCents: 15000,
    itemCount: 5,
    isPreviewSample: true,
  },
];

export const PREVIEW_SAMPLE_DETAIL: ShopDetailResponse = {
  shop: PREVIEW_SAMPLE_SHOPS[0],
  isOwner: false,
  items: [
    {
      id: "preview-item-1",
      shopId: "preview-cater-1",
      category: "Urgent Event Packages",
      name: "Shisanyama & Pap Buffet (Per Guest)",
      description: "Flame-grilled boerewors, marinated chicken thighs, pap, chakalaka, and coleslaw delivered hot in chafing trays.",
      priceCents: 11500,
      pricingUnit: "PER_PERSON",
      addons: [
        { name: "Extra grilled lamb chops", priceCents: 4500 },
        { name: "Chafing dishes & serving staff", priceCents: 35000 },
        { name: "Assorted cold drinks (per guest)", priceCents: 1800 },
      ],
      available: true,
      sortOrder: 0,
    },
    {
      id: "preview-item-2",
      shopId: "preview-cater-1",
      category: "Urgent Event Packages",
      name: "Executive Platter Box (Serves 10)",
      description: "Savory wings, beef sliders, samosas, peri-peri skewers, and dipping sauces ready for rapid dispatch.",
      priceCents: 68000,
      pricingUnit: "PER_PLATTER",
      addons: [
        { name: "Extra peri-peri sauce tray", priceCents: 6500 },
        { name: "Vegetarian swap", priceCents: 0 },
      ],
      available: true,
      sortOrder: 1,
    },
    {
      id: "preview-item-3",
      shopId: "preview-cater-1",
      category: "Add-On Services & Skills",
      name: "On-Site Braai Master & Setup (3h)",
      description: "Dedicated grill chef and assistant for live event service.",
      priceCents: 180000,
      pricingUnit: "PER_SESSION",
      durationMinutes: 180,
      addons: [
        { name: "Extra hour on site", priceCents: 45000 },
      ],
      available: true,
      sortOrder: 2,
    },
  ],
  ratings: [
    {
      id: "preview-r1",
      shopId: "preview-cater-1",
      userId: "preview-rev-1",
      stars: 5,
      comment: "Preview sample — Our original caterer cancelled on event morning and they delivered hot food for 280 guests in under 3 hours.",
      onTimeVerified: true,
      reviewerHandle: "thabo_events",
      reviewerName: "Thabo M.",
      photoUrl: "https://images.unsplash.com/photo-1555244162-803834f70033?w=800",
      createdAt: "2026-12-20T14:00:00Z",
    },
    {
      id: "preview-r2",
      shopId: "preview-cater-1",
      userId: "preview-rev-2",
      stars: 5,
      comment: "Preview sample — Clear per-person pricing and the add-on chafing trays saved our team hours.",
      onTimeVerified: true,
      reviewerHandle: "lerato_pta",
      reviewerName: "Lerato K.",
      createdAt: "2026-12-18T11:30:00Z",
    },
  ],
  posts: [
    {
      id: "preview-post-1",
      authorUserId: "preview-u1",
      authorHandle: "kasi_flame_catering",
      authorName: "Kasi Flame Rapid Catering",
      authorRoleBadge: "CATERING",
      shopId: "preview-cater-1",
      shopSlug: "preview-kasi-flame-catering",
      shopName: "Kasi Flame Rapid Catering",
      shopType: "CATERING",
      caption: "Preview sample — Emergency backup slots open in Pretoria & Centurion this weekend. Up to 350 guests in 3 hours.",
      city: "Pretoria",
      likeCount: 34,
      likedByMe: false,
      createdAt: "2026-12-24T08:15:00Z",
      isPreviewSample: true,
    },
  ],
};

export const PREVIEW_SAMPLE_POSTS: SocialPost[] = [
  {
    id: "preview-p1",
    authorUserId: "preview-u1",
    authorHandle: "kasi_flame_catering",
    authorName: "Kasi Flame Rapid Catering",
    authorRoleBadge: "CATERING",
    shopId: "preview-cater-1",
    shopSlug: "preview-kasi-flame-catering",
    shopName: "Kasi Flame Rapid Catering",
    shopType: "CATERING",
    caption: "Preview sample — Need backup catering fast? Our Hatfield kitchen can turn around hot platters & buffet trays for up to 350 guests in 3 hours.",
    city: "Pretoria",
    likeCount: 42,
    likedByMe: true,
    createdAt: "2026-12-24T09:10:00Z",
    isPreviewSample: true,
  },
  {
    id: "preview-p2",
    authorUserId: "preview-u5",
    authorHandle: "pretoria_nights",
    authorName: "Pretoria Nights Live",
    authorRoleBadge: "ORGANIZER",
    caption: "Preview sample — Doors open at 18:00 tonight in Menlyn! Looking for a food stall and a photographer to partner for our New Year's Eve rooftop lineup.",
    city: "Pretoria",
    likeCount: 68,
    likedByMe: false,
    createdAt: "2026-12-24T08:40:00Z",
    isPreviewSample: true,
  },
  {
    id: "preview-p3",
    authorUserId: "preview-u3",
    authorHandle: "crown_fades_studio",
    authorName: "Crown Fades & Salon Studio",
    authorRoleBadge: "SERVICES",
    shopId: "preview-service-1",
    shopSlug: "preview-crown-fades-studio",
    shopName: "Crown Fades & Salon Studio",
    shopType: "SERVICES",
    caption: "Preview sample — Updated our festive price list: Skin Fade R80 (30 min), Beard Sculpt R50, House Call R200. Tap our shop to customise extras.",
    city: "Johannesburg",
    likeCount: 29,
    likedByMe: false,
    createdAt: "2026-12-24T07:55:00Z",
    isPreviewSample: true,
  },
  {
    id: "preview-p4",
    authorUserId: "preview-u6",
    authorHandle: "sipho_d",
    authorName: "Sipho Dlamini",
    authorRoleBadge: "MEMBER",
    caption: "Preview sample — Shoutout to the Pretoria caterers who actually deliver on time. Checking out weekend menus on Azantix before tonight's show!",
    city: "Pretoria",
    likeCount: 15,
    likedByMe: false,
    createdAt: "2026-12-24T07:20:00Z",
    isPreviewSample: true,
  },
];

export const PREVIEW_SAMPLE_WALL: UserWallResponse = {
  handle: "kasi_flame_host",
  userId: "preview-u-wall",
  organizerTier: "TIER_2",
  organizerEmblem: "GOLD_TICK",
  roles: {
    canPostPersonal: true,
    canPostAsShop: true,
    canPostAsOrganizer: true,
  },
  shops: [PREVIEW_SAMPLE_SHOPS[0]],
  events: [
    {
      id: "preview-ev-1",
      slug: "pretoria-rooftop-amapiano-sunset",
      title: "Pretoria Rooftop Amapiano Sunset",
      category: "Music",
      city: "Pretoria",
      venueName: "Menlyn Sky Terrace",
      startDateTime: "2026-12-28T16:00:00+02:00",
      bannerImageUrl: null,
      status: "published",
    },
    {
      id: "preview-ev-2",
      slug: "hatfield-night-food-market",
      title: "Hatfield Night Food & Beats Market",
      category: "Food & Drink",
      city: "Pretoria",
      venueName: "Hatfield Square Courtyard",
      startDateTime: "2027-01-04T17:00:00+02:00",
      bannerImageUrl: null,
      status: "published",
    },
  ],
  posts: [
    {
      id: "preview-wall-post-1",
      authorUserId: "preview-u-wall",
      authorHandle: "kasi_flame_host",
      authorName: "Thabo Mokoena (Preview sample)",
      authorRoleBadge: "ORGANIZER",
      organizerTier: "TIER_2",
      organizerEmblem: "GOLD_TICK",
      caption: "Menlyn Sky Terrace doors open at 4 PM this Sunday. Early-bird tickets are 85% gone — grab your squad passes before the price jumps.",
      city: "Pretoria",
      likeCount: 64,
      likedByMe: true,
      repostCount: 14,
      createdAt: "2026-12-24T15:30:00+02:00",
      isPreviewSample: true,
    },
    {
      id: "preview-wall-repost-1",
      authorUserId: "preview-u-wall",
      authorHandle: "kasi_flame_host",
      authorName: "Thabo Mokoena (Preview sample)",
      authorRoleBadge: "MEMBER",
      organizerTier: "FREE",
      organizerEmblem: "NONE",
      caption: "Can vouch for these guys — saved our corporate year-end when our first caterer cancelled last minute!",
      city: "Pretoria",
      likeCount: 29,
      likedByMe: false,
      repostCount: 6,
      repostedShop: {
        id: "preview-cater-1",
        slug: "preview-kasi-flame-catering",
        name: "Kasi Flame Rapid Catering",
        shopType: "CATERING",
        city: "Pretoria",
        ratingAvg: 4.9,
        ratingCount: 48,
        urgentAvailable: true,
      },
      createdAt: "2026-12-24T12:15:00+02:00",
      isPreviewSample: true,
    },
    {
      id: "preview-wall-repost-2",
      authorUserId: "preview-u-wall",
      authorHandle: "kasi_flame_host",
      authorName: "Thabo Mokoena (Preview sample)",
      authorRoleBadge: "MEMBER",
      organizerTier: "FREE",
      organizerEmblem: "NONE",
      caption: "Fresh cut sorted before Sunday's rooftop set.",
      city: "Johannesburg",
      likeCount: 19,
      likedByMe: false,
      repostCount: 3,
      repostedPost: {
        id: "preview-post-2",
        authorHandle: "crown_fades_studio",
        authorName: "Crown Fades & Salon Studio",
        authorRoleBadge: "SERVICES",
        caption: "Saturday fade & braids slots open in Braamfontein & Rosebank. Skin fade R100, beard trim R50, mobile house call R250.",
        city: "Johannesburg",
        createdAt: "2026-12-24T09:00:00+02:00",
      },
      createdAt: "2026-12-24T10:05:00+02:00",
      isPreviewSample: true,
    },
  ],
  isPreviewSample: true,
};
