/**
 * Server-backed Like, Save, Going and comments for events in the Home event feed.
 * Counts and the viewer's own choices live in PostgreSQL (event_engagements, event_comments),
 * so they follow the account across devices instead of staying in this browser's localStorage.
 */

export type EngageKind = "LIKE" | "SAVE" | "GOING";

export type EventEngagement = {
  eventId: string;
  likeCount: number;
  saveCount: number;
  goingCount: number;
  commentCount: number;
  liked: boolean;
  saved: boolean;
  going: boolean;
};

export type EventComment = {
  id: string;
  eventId: string;
  userId: string;
  handle?: string | null;
  displayName?: string | null;
  avatarUrl?: string | null;
  body: string;
  createdAt?: string | null;
  isOwner?: boolean;
  canDelete?: boolean;
};

export const EVENT_COMMENT_MAX = 500;
export const ENGAGEMENT_BATCH_MAX = 60;

export function emptyEngagement(eventId: string): EventEngagement {
  return { eventId, likeCount: 0, saveCount: 0, goingCount: 0, commentCount: 0, liked: false, saved: false, going: false };
}

function count(v: unknown): number {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

/** Normalises one API row, tolerating missing fields from older responses. */
export function normaliseEngagement(raw: unknown, fallbackId = ""): EventEngagement {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  return {
    eventId: typeof r.eventId === "string" && r.eventId ? r.eventId : fallbackId,
    likeCount: count(r.likeCount),
    saveCount: count(r.saveCount),
    goingCount: count(r.goingCount),
    commentCount: count(r.commentCount),
    liked: r.liked === true,
    saved: r.saved === true,
    going: r.going === true,
  };
}

/** Turns the batch response into a map keyed by event id. */
export function engagementMap(response: unknown): Record<string, EventEngagement> {
  const out: Record<string, EventEngagement> = {};
  const r = (response && typeof response === "object" ? response : {}) as Record<string, unknown>;
  const list = Array.isArray(r.events) ? r.events : [];
  for (const item of list) {
    const e = normaliseEngagement(item);
    if (e.eventId) out[e.eventId] = e;
  }
  return out;
}

/** Splits ids into batches the API accepts (at most 60 per request). */
export function batchIds(ids: string[], size = ENGAGEMENT_BATCH_MAX): string[][] {
  const unique = Array.from(new Set(ids.filter((id) => /^[0-9a-f-]{36}$/i.test(id))));
  const out: string[][] = [];
  for (let i = 0; i < unique.length; i += size) out.push(unique.slice(i, i + size));
  return out;
}

export function engagementsPath(ids: string[]): string {
  return "/api/v1/events/engagements?ids=" + ids.map(encodeURIComponent).join(",");
}

const FLAG: Record<EngageKind, "liked" | "saved" | "going"> = { LIKE: "liked", SAVE: "saved", GOING: "going" };
const COUNT: Record<EngageKind, "likeCount" | "saveCount" | "goingCount"> = { LIKE: "likeCount", SAVE: "saveCount", GOING: "goingCount" };

/** Optimistic toggle: flips the viewer's flag and moves the matching count by one (never below zero). */
export function optimisticToggle(state: EventEngagement, kind: EngageKind): EventEngagement {
  const flag = FLAG[kind];
  const key = COUNT[kind];
  const on = !state[flag];
  return { ...state, [flag]: on, [key]: Math.max(0, state[key] + (on ? 1 : -1)) };
}

export function withCommentCount(state: EventEngagement, commentCount: number): EventEngagement {
  return { ...state, commentCount: count(commentCount) };
}

/** Trims a comment and checks 1 to 500 characters. Returns null when it cannot be posted. */
export function cleanEventComment(raw: string): string | null {
  const body = raw.replace(/\s+/g, " ").trim();
  if (!body || body.length > EVENT_COMMENT_MAX) return null;
  return body;
}

export function signInToEngageHref(reason: "like" | "save" | "going" | "comment"): string {
  return "/login?next=" + encodeURIComponent("/") + "&reason=" + reason;
}

export function countLabel(n: number, one: string, many: string): string {
  return n + " " + (n === 1 ? one : many);
}

// ---------- Video posts (up to 60 seconds) ----------

export const VIDEO_UPLOAD_PATH = "/api/v1/uploads/video";
export const VIDEO_MAX_BYTES = 50 * 1024 * 1024;
export const VIDEO_MAX_SECONDS = 60;
export const VIDEO_ACCEPT = "video/mp4,video/webm,.mp4,.webm";

/** Client-side check before upload. Returns a problem message, or null when the file looks fine. */
export function videoFileProblem(file: { name: string; type: string; size: number }): string | null {
  const name = (file.name || "").toLowerCase();
  const type = (file.type || "").toLowerCase();
  const okType = type === "video/mp4" || type === "video/webm" || ((!type || type === "application/octet-stream") && (name.endsWith(".mp4") || name.endsWith(".webm")));
  if (!okType) return "Choose an MP4 or WebM video.";
  if (file.size <= 0) return "That video is empty. Choose another one.";
  if (file.size > VIDEO_MAX_BYTES) return "Videos can be at most 50 MB.";
  return null;
}

/** Duration check. Browsers report Infinity for some WebM files; then the server decides. */
export function videoDurationProblem(seconds: number | null | undefined): string | null {
  if (seconds == null || !Number.isFinite(seconds)) return null;
  if (seconds <= 0) return "That video could not be read. Try another MP4 or WebM.";
  if (seconds > VIDEO_MAX_SECONDS + 0.5) return "Videos can be at most 60 seconds. Trim it and try again.";
  return null;
}

export function videoSecondsForUpload(seconds: number | null | undefined): number | null {
  if (seconds == null || !Number.isFinite(seconds) || seconds <= 0) return null;
  return Math.min(VIDEO_MAX_SECONDS, Math.max(1, Math.ceil(seconds)));
}
