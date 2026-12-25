import type { SocialPost } from "./shops";

/** Client helpers for the Azantix For You / Following feed. Mirrors the backend FeedRankingRules. */

export type FeedMode = "for_you" | "following";
export type FeedbackAction = "NOT_INTERESTED" | "MUTE_AUTHOR" | "UNDO";
export type FeedTargetType = "POST" | "EVENT" | "SHOP";
export type FeedInteractionAction = "VIEW" | "OPEN" | "CLICK" | "SHARE";

export type RankedPost = SocialPost & { rankingReason?: string | null; rankingScore?: number | null };

export type RankedFeedResponse = {
  mode: FeedMode;
  total: number;
  followingCount: number;
  city?: string | null;
  posts: RankedPost[];
  /** True when the ranked endpoint was unavailable and the plain newest-first list was used instead. */
  fallback?: boolean;
};

export const FEED_MODES: { value: FeedMode; label: string }[] = [
  { value: "for_you", label: "For You" },
  { value: "following", label: "Following" },
];

export const FEED_CITY_KEY = "azantix-feed-city";
const HIDDEN_KEY = "azantix-feed-hidden";

export function parseFeedMode(raw: string | null | undefined): FeedMode {
  return raw === "following" ? "following" : "for_you";
}

/** Short chip label for a ranking reason ("Near you · Pretoria" becomes "Near Pretoria"). */
export function reasonChipLabel(reason: string | null | undefined): string | null {
  if (!reason) return null;
  const r = reason.trim();
  if (!r) return null;
  const near = /^Near you\s*·\s*(.+)$/i.exec(r);
  if (near) return "Near " + near[1].trim();
  return r;
}

export function feedbackToastMessage(action: FeedbackAction, handle?: string | null): string {
  if (action === "MUTE_AUTHOR") return "Muted @" + (handle || "this account") + ". You won't see their posts.";
  if (action === "NOT_INTERESTED") return "Got it. We'll show fewer posts like this.";
  return "Restored.";
}

export function feedbackNeedsSignIn(action: FeedbackAction): string {
  return action === "MUTE_AUTHOR" ? "Sign in to mute accounts" : "Sign in to hide posts";
}

// ---- Locally hidden posts (instant removal, and the fallback when the API is older) ----

type HiddenState = { posts: string[]; authors: string[] };

function readHidden(): HiddenState {
  if (typeof window === "undefined") return { posts: [], authors: [] };
  try {
    const raw = localStorage.getItem(HIDDEN_KEY);
    const parsed = raw ? (JSON.parse(raw) as Partial<HiddenState>) : {};
    return { posts: parsed.posts || [], authors: parsed.authors || [] };
  } catch {
    return { posts: [], authors: [] };
  }
}

function writeHidden(state: HiddenState) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(HIDDEN_KEY, JSON.stringify(state));
  } catch {
    /* storage full or blocked: hiding still works for this page view */
  }
}

export function rememberHidden(post: Pick<SocialPost, "id" | "authorUserId">, action: FeedbackAction) {
  const s = readHidden();
  if (action === "NOT_INTERESTED" && !s.posts.includes(post.id)) s.posts.push(post.id);
  if (action === "MUTE_AUTHOR" && !s.authors.includes(post.authorUserId)) s.authors.push(post.authorUserId);
  if (action === "UNDO") {
    s.posts = s.posts.filter((id) => id !== post.id);
    s.authors = s.authors.filter((id) => id !== post.authorUserId);
  }
  writeHidden(s);
}

export function filterHiddenPosts<T extends Pick<SocialPost, "id" | "authorUserId">>(posts: T[]): T[] {
  const s = readHidden();
  if (s.posts.length === 0 && s.authors.length === 0) return posts;
  return posts.filter((p) => !s.posts.includes(p.id) && !s.authors.includes(p.authorUserId));
}

export function readFeedCity(): string {
  if (typeof window === "undefined") return "";
  try {
    return localStorage.getItem(FEED_CITY_KEY) || "";
  } catch {
    return "";
  }
}

export function saveFeedCity(city: string) {
  if (typeof window === "undefined") return;
  try {
    if (city.trim()) localStorage.setItem(FEED_CITY_KEY, city.trim());
    else localStorage.removeItem(FEED_CITY_KEY);
  } catch {
    /* ignore */
  }
}

// ---- Local ranking used for preview samples and as the graceful fallback ----

export function freshness(ageHours: number): number {
  return 1 / Math.pow(Math.max(0, ageHours) + 2, 1.35);
}

export function weightedEngagement(p: Pick<SocialPost, "likeCount" | "totalReactions" | "commentCount" | "repostCount">, opens = 0): number {
  const reactions = Math.max(p.totalReactions ?? 0, p.likeCount ?? 0);
  return (p.repostCount ?? 0) * 5 + (p.commentCount ?? 0) * 4 + reactions * 1.5 + opens * 0.5;
}

export function sameCity(a?: string | null, b?: string | null): boolean {
  const x = (a || "").trim().toLowerCase();
  const y = (b || "").trim().toLowerCase();
  if (!x || !y) return false;
  return x === y || x.includes(y) || y.includes(x);
}

export function scorePostLocally(p: SocialPost, city: string, now = Date.now()): { score: number; reason: string | null } {
  const created = p.createdAt ? Date.parse(p.createdAt) : NaN;
  const age = Number.isFinite(created) ? Math.max(0, (now - created) / 3_600_000) : 720;
  const engagement = weightedEngagement(p);
  const local = sameCity(p.city, city);
  const newLocal = local && age < 6;
  const breakout = engagement >= 6 && age <= 24;
  const score = freshness(age) * (1 + engagement) * 4 + (local ? 3 : 0) + (newLocal ? 2.2 : 0) + (breakout ? 2.5 : 0);
  let reason: string | null = null;
  if (newLocal) reason = "New local post";
  else if (local) reason = "Near you · " + city.trim();
  else if (breakout || engagement >= 6) reason = "Trending";
  return { score, reason };
}

/** Ranks posts locally with the same signals, then applies the diversity cap (max 2 per author in the first 10). */
export function rankLocally(posts: SocialPost[], city: string, now = Date.now()): RankedPost[] {
  const scored: RankedPost[] = posts.map((p) => {
    const { score, reason } = scorePostLocally(p, city, now);
    return { ...p, rankingScore: score, rankingReason: reason };
  });
  scored.sort((a, b) => (b.rankingScore ?? 0) - (a.rankingScore ?? 0));
  const head: RankedPost[] = [];
  const deferred: RankedPost[] = [];
  const counts = new Map<string, number>();
  let i = 0;
  while (i < scored.length && head.length < 10) {
    const s = scored[i++];
    const n = counts.get(s.authorUserId) ?? 0;
    if (n >= 2) {
      deferred.push(s);
      continue;
    }
    counts.set(s.authorUserId, n + 1);
    head.push(s);
  }
  return [...head, ...deferred, ...scored.slice(i)];
}

/** Following feed fallback: newest first, only the viewer's own posts and accounts they follow. */
export function followingLocally(posts: SocialPost[], viewerId: string | null, followingIds: string[]): RankedPost[] {
  const set = new Set(followingIds);
  return posts
    .filter((p) => (viewerId && p.authorUserId === viewerId) || set.has(p.authorUserId))
    .sort((a, b) => Date.parse(b.createdAt || "") - Date.parse(a.createdAt || ""))
    .map((p) => ({ ...p, rankingReason: viewerId && p.authorUserId === viewerId ? null : "Following" }));
}
