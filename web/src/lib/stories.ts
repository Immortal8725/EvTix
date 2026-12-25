import { api } from "./api";

/** Server-backed 24-hour Stories and Premier Promoter (Tier 3) Recurring Stories. */

export type StoryRecurrenceRule = "NONE" | "DAILY" | "WEEKLY";
export type StoryDay = "MON" | "TUE" | "WED" | "THU" | "FRI" | "SAT" | "SUN";
export type StoryEmoji = "HEART" | "FIRE" | "CLAP" | "LAUGH" | "HYPE";
export type StoryBackground = "obsidian" | "charcoal" | "gold" | "emerald";

export const STORY_DAYS: { code: StoryDay; short: string; label: string }[] = [
  { code: "MON", short: "Mon", label: "Monday" },
  { code: "TUE", short: "Tue", label: "Tuesday" },
  { code: "WED", short: "Wed", label: "Wednesday" },
  { code: "THU", short: "Thu", label: "Thursday" },
  { code: "FRI", short: "Fri", label: "Friday" },
  { code: "SAT", short: "Sat", label: "Saturday" },
  { code: "SUN", short: "Sun", label: "Sunday" },
];

export const STORY_CAPTION_MAX = 280;
export const STORY_REPLY_MAX = 280;

export const STORY_REACTIONS: { emoji: StoryEmoji; glyph: string; label: string }[] = [
  { emoji: "HEART", glyph: "❤️", label: "Love" },
  { emoji: "FIRE", glyph: "🔥", label: "Fire" },
  { emoji: "CLAP", glyph: "👏", label: "Clap" },
  { emoji: "LAUGH", glyph: "😂", label: "Laugh" },
  { emoji: "HYPE", glyph: "🙌", label: "Hype" },
];

/** Text-story swatches in the Azantix Obsidian, Charcoal, Rich Gold and Deep Emerald identity. */
export const STORY_BACKGROUNDS: { key: StoryBackground; label: string; css: string; fg: string }[] = [
  { key: "obsidian", label: "Obsidian", css: "#121212", fg: "#F5F2EB" },
  { key: "charcoal", label: "Charcoal", css: "#1E1E1E", fg: "#F5F2EB" },
  { key: "gold", label: "Rich Gold", css: "linear-gradient(150deg, #3a2f1d 0%, #8a7048 50%, #C5A880 100%)", fg: "#121212" },
  { key: "emerald", label: "Deep Emerald", css: "linear-gradient(150deg, #022c22 0%, #065f46 55%, #059669 100%)", fg: "#F5F2EB" },
];

export function storyBackground(key: string | null | undefined) {
  return STORY_BACKGROUNDS.find((b) => b.key === key) ?? STORY_BACKGROUNDS[0];
}

export type UserStory = {
  id: string;
  userId: string;
  imageUrl?: string | null;
  caption?: string | null;
  backgroundStyle?: string | null;
  linkedEventId?: string | null;
  linkedEvent?: { id: string; title: string; slug: string } | null;
  handle?: string | null;
  displayName: string;
  avatarUrl?: string | null;
  tier?: string;
  tierEmblem?: string;
  isRecurring: boolean;
  recurrenceRule: StoryRecurrenceRule;
  recurrenceDays?: string | null;
  recurrenceActive: boolean;
  expiresAt?: string | null;
  lastPublishedAt?: string | null;
  createdAt?: string | null;
  reactionCount: number;
  reactionCounts?: Partial<Record<StoryEmoji, number>>;
  myReaction?: StoryEmoji | null;
  replyCount: number;
  viewCount: number;
  isOwner: boolean;
  ownerStillTier3?: boolean;
};

export type StoryReplyItem = {
  id: string;
  userId: string;
  body: string;
  createdAt: string;
  handle?: string | null;
  displayName?: string | null;
  avatarUrl?: string | null;
};

export type CreateStoryInput = {
  imageUrl?: string | null;
  caption?: string | null;
  backgroundStyle?: StoryBackground | null;
  linkedEventId?: string | null;
  recurrenceRule?: StoryRecurrenceRule;
  recurrenceDays?: StoryDay[];
};

export type StoryGroup = {
  userId: string;
  displayName: string;
  handle?: string | null;
  avatarUrl?: string | null;
  tierEmblem?: string;
  isRecurring: boolean;
  isOwner: boolean;
  stories: UserStory[];
};

export const STORIES_CHANGED_EVENT = "azantix:stories-changed";

export function notifyStoriesChanged() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(STORIES_CHANGED_EVENT));
}

export async function fetchStories(): Promise<UserStory[]> {
  const r = await api<{ stories: UserStory[] }>("/api/v1/stories");
  return r.stories || [];
}

export async function fetchMyStories(): Promise<{ stories: UserStory[]; canUseRecurringStories: boolean; tier: string }> {
  const r = await api<{ stories: UserStory[]; canUseRecurringStories: boolean; tier: string }>("/api/v1/stories/mine");
  return { stories: r.stories || [], canUseRecurringStories: !!r.canUseRecurringStories, tier: r.tier || "FREE" };
}

export function createStory(input: CreateStoryInput): Promise<UserStory> {
  return api<UserStory>("/api/v1/stories", { method: "POST", body: JSON.stringify(input) });
}

export function updateStoryRecurrence(
  id: string,
  patch: { recurrenceActive?: boolean; recurrenceRule?: StoryRecurrenceRule; recurrenceDays?: StoryDay[] },
): Promise<UserStory> {
  return api<UserStory>("/api/v1/stories/" + encodeURIComponent(id) + "/recurrence", {
    method: "PATCH",
    body: JSON.stringify(patch),
  });
}

export function deleteStory(id: string): Promise<{ deleted: boolean }> {
  return api("/api/v1/stories/" + encodeURIComponent(id), { method: "DELETE" });
}

export function recordStoryView(id: string): Promise<{ viewCount: number }> {
  return api("/api/v1/stories/" + encodeURIComponent(id) + "/view", { method: "POST" });
}

export type StoryReactionState = {
  storyId: string;
  reactionCounts: Record<StoryEmoji, number>;
  reactionCount: number;
  myReaction: StoryEmoji | null;
};

export function reactToStory(id: string, emoji: StoryEmoji): Promise<StoryReactionState> {
  return api("/api/v1/stories/" + encodeURIComponent(id) + "/react", {
    method: "POST",
    body: JSON.stringify({ emoji }),
  });
}

export async function fetchStoryReplies(id: string): Promise<StoryReplyItem[]> {
  const r = await api<{ replies: StoryReplyItem[] }>("/api/v1/stories/" + encodeURIComponent(id) + "/replies");
  return r.replies || [];
}

export function replyToStory(id: string, body: string): Promise<StoryReplyItem> {
  return api("/api/v1/stories/" + encodeURIComponent(id) + "/replies", {
    method: "POST",
    body: JSON.stringify({ body }),
  });
}

/** Parses "FRI,SAT,SUN" (or an array) into ordered, de-duplicated day codes. */
export function parseStoryDays(raw: string | string[] | null | undefined): StoryDay[] {
  const parts = Array.isArray(raw) ? raw : (raw || "").split(/[,\s]+/);
  const set = new Set<string>();
  for (const p of parts) {
    const code = (p || "").trim().toUpperCase().slice(0, 3);
    if (STORY_DAYS.some((d) => d.code === code)) set.add(code);
  }
  return STORY_DAYS.filter((d) => set.has(d.code)).map((d) => d.code);
}

/** Adds or removes a day, keeping Monday-first order. */
export function toggleStoryDay(days: StoryDay[], day: StoryDay): StoryDay[] {
  const set = new Set(days);
  if (set.has(day)) set.delete(day);
  else set.add(day);
  return STORY_DAYS.filter((d) => set.has(d.code)).map((d) => d.code);
}

function joinShort(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return items.slice(0, -1).join(", ") + " & " + items[items.length - 1];
}

/** "Repeats daily", "Repeats every Fri, Sat & Sun", "Repeats every day" when all 7 days are picked. */
export function recurrenceLabel(rule: StoryRecurrenceRule | string | null | undefined, days?: string | string[] | null): string {
  const r = (rule || "NONE").toUpperCase();
  if (r === "DAILY") return "Repeats daily";
  if (r !== "WEEKLY") return "";
  const parsed = parseStoryDays(days);
  if (parsed.length === 0) return "Repeats weekly";
  if (parsed.length === 7) return "Repeats every day";
  const short = parsed.map((d) => STORY_DAYS.find((x) => x.code === d)!.short);
  return "Repeats every " + joinShort(short);
}

/** Client-side hint only: the API enforces Tier 3 on the server and ignores anything the browser claims. */
export function canUseRecurringStories(
  tier: string | null | undefined,
  role?: string | null,
  serverEntitlement?: boolean | null,
): boolean {
  if (serverEntitlement === true) return true;
  if ((tier || "").toUpperCase() === "TIER_3") return true;
  const r = (role || "").toLowerCase();
  return r === "admin" || r === "super_admin";
}

/** Groups stories by author, keeping the feed order (newest first) of each author's first story. */
export function groupStoriesByAuthor(stories: UserStory[]): StoryGroup[] {
  const groups = new Map<string, StoryGroup>();
  for (const s of stories) {
    const g = groups.get(s.userId);
    if (g) {
      g.stories.push(s);
      g.isRecurring = g.isRecurring || s.isRecurring;
      continue;
    }
    groups.set(s.userId, {
      userId: s.userId,
      displayName: s.displayName,
      handle: s.handle,
      avatarUrl: s.avatarUrl,
      tierEmblem: s.tierEmblem,
      isRecurring: s.isRecurring,
      isOwner: s.isOwner,
      stories: [s],
    });
  }
  for (const g of groups.values()) {
    g.stories.sort((a, b) => (a.createdAt || "").localeCompare(b.createdAt || ""));
  }
  return [...groups.values()];
}

/** Short "3h" / "45m" age label for the viewer header. */
export function storyAge(iso: string | null | undefined, now = Date.now()): string {
  if (!iso) return "";
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return "";
  const mins = Math.max(0, Math.floor((now - t) / 60000));
  if (mins < 60) return mins + "m";
  return Math.floor(mins / 60) + "h";
}
