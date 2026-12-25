/**
 * Pure helpers for emoji reactions and comments on community posts.
 * Kept free of React so the state transitions can be unit tested.
 */
import type { PostReactionEmoji, ReactionCounts, SocialPost } from "./shops";

export const POST_REACTIONS: { key: PostReactionEmoji; emoji: string; label: string }[] = [
  { key: "HEART", emoji: "❤️", label: "Love" },
  { key: "FIRE", emoji: "🔥", label: "Fire" },
  { key: "CLAP", emoji: "👏", label: "Clap" },
  { key: "LAUGH", emoji: "😂", label: "Laugh" },
  { key: "HYPE", emoji: "🙌", label: "Hype" },
];

export function isPostReaction(v: unknown): v is PostReactionEmoji {
  return typeof v === "string" && POST_REACTIONS.some((r) => r.key === v);
}

export function reactionEmoji(key: string | null | undefined): string {
  return POST_REACTIONS.find((r) => r.key === key)?.emoji ?? "♡";
}

export function reactionLabel(key: string | null | undefined): string {
  return POST_REACTIONS.find((r) => r.key === key)?.label ?? "React";
}

export function emptyReactionCounts(): ReactionCounts {
  return { HEART: 0, FIRE: 0, CLAP: 0, LAUGH: 0, HYPE: 0 };
}

export function normaliseCounts(counts: Partial<ReactionCounts> | null | undefined): ReactionCounts {
  const out = emptyReactionCounts();
  if (!counts) return out;
  for (const r of POST_REACTIONS) {
    const n = counts[r.key];
    out[r.key] = typeof n === "number" && Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0;
  }
  return out;
}

export function totalReactions(counts: Partial<ReactionCounts> | null | undefined): number {
  const c = normaliseCounts(counts);
  return POST_REACTIONS.reduce((sum, r) => sum + c[r.key], 0);
}

/** The viewer's current reaction, falling back to a legacy heart like from older API responses. */
export function currentReaction(post: Pick<SocialPost, "myReaction" | "likedByMe">): PostReactionEmoji | null {
  if (isPostReaction(post.myReaction)) return post.myReaction;
  if (post.myReaction === null) return null;
  return post.likedByMe ? "HEART" : null;
}

/** Counts for a post, falling back to treating likeCount as hearts for older API responses. */
export function postReactionCounts(post: Pick<SocialPost, "reactionCounts" | "likeCount">): ReactionCounts {
  if (post.reactionCounts) return normaliseCounts(post.reactionCounts);
  const c = emptyReactionCounts();
  c.HEART = Math.max(0, post.likeCount || 0);
  return c;
}

export type ReactionState = {
  myReaction: PostReactionEmoji | null;
  reactionCounts: ReactionCounts;
};

/** Tapping the same emoji removes it, a different emoji switches, none adds it. */
export function applyReaction(state: ReactionState, picked: PostReactionEmoji): ReactionState {
  const counts = normaliseCounts(state.reactionCounts);
  const current = state.myReaction;
  if (current === picked) {
    counts[picked] = Math.max(0, counts[picked] - 1);
    return { myReaction: null, reactionCounts: counts };
  }
  if (current) counts[current] = Math.max(0, counts[current] - 1);
  counts[picked] = counts[picked] + 1;
  return { myReaction: picked, reactionCounts: counts };
}

/** Optimistic update of a post for a reaction tap. */
export function optimisticReact(post: SocialPost, picked: PostReactionEmoji): SocialPost {
  const next = applyReaction({ myReaction: currentReaction(post), reactionCounts: postReactionCounts(post) }, picked);
  const total = totalReactions(next.reactionCounts);
  return {
    ...post,
    myReaction: next.myReaction,
    reactionCounts: next.reactionCounts,
    likedByMe: next.myReaction !== null,
    likeCount: total,
  };
}

/** Applies the server's authoritative reaction response to a post. */
export function applyReactionResponse(
  post: SocialPost,
  res: { myReaction?: string | null; reactionCounts?: Partial<ReactionCounts> | null; liked?: boolean; likeCount?: number },
): SocialPost {
  const counts = res.reactionCounts ? normaliseCounts(res.reactionCounts) : postReactionCounts(post);
  const mine = isPostReaction(res.myReaction) ? res.myReaction : null;
  return {
    ...post,
    myReaction: mine,
    reactionCounts: counts,
    likedByMe: typeof res.liked === "boolean" ? res.liked : mine !== null,
    likeCount: typeof res.likeCount === "number" ? res.likeCount : totalReactions(counts),
  };
}

export const COMMENT_MAX = 1000;

/** Trims a comment. Returns null when blank; throws nothing, callers check length separately. */
export function cleanComment(text: string): string | null {
  const t = (text || "").trim();
  return t ? t : null;
}

export function withCommentCount(post: SocialPost, delta: number, absolute?: number): SocialPost {
  const base = typeof post.commentCount === "number" ? post.commentCount : 0;
  const next = typeof absolute === "number" ? absolute : base + delta;
  return { ...post, commentCount: Math.max(0, next) };
}

/** Friendly message for a failed reaction or comment, with a flag for "please sign in". */
export function engagementErrorMessage(
  err: unknown,
  action: "react" | "comment" | "delete",
): { message: string; signIn: boolean } {
  const status = err && typeof err === "object" && "status" in err ? Number((err as { status: unknown }).status) : NaN;
  const raw = err instanceof Error ? err.message : "";
  if (status === 401 || raw === "Sign in to continue") {
    return {
      message: action === "react" ? "Sign in to react" : action === "comment" ? "Sign in to comment" : "Sign in to continue",
      signIn: true,
    };
  }
  if (status === 403) {
    return { message: raw && raw !== "You do not have access to that" ? raw : "Your account can't do that here.", signIn: false };
  }
  if (status === 404) return { message: "This post is no longer available.", signIn: false };
  if (Number.isFinite(status) && status >= 400 && status < 500 && raw) return { message: raw, signIn: false };
  if (action === "react") return { message: "Couldn't save your reaction. Please try again.", signIn: false };
  if (action === "delete") return { message: "Couldn't delete that comment. Please try again.", signIn: false };
  return { message: "Couldn't post your comment. Please try again.", signIn: false };
}

/** Short relative time such as "now", "5m", "3h", "2d", or a date for older comments. */
export function relativeTime(iso: string | null | undefined, now: number = Date.now()): string {
  if (!iso) return "";
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return "";
  const s = Math.max(0, Math.floor((now - t) / 1000));
  if (s < 45) return "now";
  const m = Math.floor(s / 60);
  if (m < 60) return Math.max(1, m) + "m";
  const h = Math.floor(m / 60);
  if (h < 24) return h + "h";
  const d = Math.floor(h / 24);
  if (d < 7) return d + "d";
  return new Date(t).toLocaleDateString("en-ZA", { day: "numeric", month: "short" });
}
