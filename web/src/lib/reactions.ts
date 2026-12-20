/**
 * Instagram-style reactions for stories and comments (event reviews).
 *
 * Azantix has no reactions or story-reply storage on the server yet, so these are kept in this
 * browser only, per signed-in account, the same way feed likes are. Nothing here is sent to the
 * server and no reaction counts are ever shown, because there are no real counts to show.
 */

export const REACTIONS = [
  { emoji: "❤️", label: "Love" },
  { emoji: "🔥", label: "Fire" },
  { emoji: "👏", label: "Clap" },
  { emoji: "😂", label: "Laugh" },
] as const;

export type ReactionEmoji = (typeof REACTIONS)[number]["emoji"];
export type ReactionTarget = "story" | "review";

export function isReaction(v: unknown): v is ReactionEmoji {
  return REACTIONS.some((r) => r.emoji === v);
}

export function reactionLabel(emoji: string): string {
  return REACTIONS.find((r) => r.emoji === emoji)?.label ?? "";
}

/** Tapping the reaction you already chose removes it; tapping another one switches to it. */
export function nextReaction(current: string, picked: ReactionEmoji): ReactionEmoji | "" {
  return current === picked ? "" : picked;
}

export function reactionStorageKey(target: ReactionTarget, userId: string, id: string): string {
  return "azantix." + target + "-reaction.local.v1:" + userId + ":" + id;
}

export function storyLikeStorageKey(userId: string, eventId: string): string {
  return "azantix.story-like.local.v1:" + userId + ":" + eventId;
}

export function storyReplyStorageKey(userId: string, eventId: string): string {
  return "azantix.story-replies.local.v1:" + userId + ":" + eventId;
}

export function postReplyStorageKey(userId: string, eventId: string): string {
  return "azantix.post-replies.local.v1:" + userId + ":" + eventId;
}

export const REPLY_MAX = 500;
const REPLIES_KEPT = 20;

export type StoryReply = { text: string; at: string };

/** Trims a reply and collapses runs of blank space. Returns null when nothing is left. */
export function cleanReply(text: string): string | null {
  const t = text.replace(/\s+/g, " ").trim().slice(0, REPLY_MAX);
  return t ? t : null;
}

export function parseReplies(raw: string | null): StoryReply[] {
  if (!raw) return [];
  try {
    const v = JSON.parse(raw) as unknown;
    if (!Array.isArray(v)) return [];
    return v.filter((r): r is StoryReply => !!r && typeof r.text === "string" && typeof r.at === "string");
  } catch {
    return [];
  }
}

export function addReply(list: StoryReply[], text: string, at: string): StoryReply[] {
  const clean = cleanReply(text);
  if (!clean) return list;
  return [...list, { text: clean, at }].slice(-REPLIES_KEPT);
}
