import { api } from "./api";

export const MAX_THOUGHT_NOTE = 60;

export type DashboardRange = "28d" | "7d" | "today";

export type NoteContact = {
  userId: string;
  handle: string;
  displayName: string;
  avatarUrl?: string | null;
  thoughtNote?: string | null;
  thoughtUpdatedAt?: string | null;
  threadId?: string | null;
};

export type DmNotesResponse = {
  myNote: NoteContact;
  contacts: NoteContact[];
};

export type UnansweredComment = {
  id: string;
  postId: string;
  postSnippet: string;
  commentSnippet: string;
  actorHandle: string;
  actorName: string;
  actorAvatar?: string | null;
  createdAt: string;
};

export type CreatorDashboardResponse = {
  creator: {
    handle: string;
    displayName: string;
    avatarUrl?: string | null;
    followerCount: number;
    postsCount: number;
  };
  unansweredComments: UnansweredComment[];
  thisWeek: {
    postsCount: number;
    postsTarget: number;
    commentsCount: number;
    commentsTarget: number;
    reactionsCount: number;
    reactionsTarget: number;
  };
  analytics: {
    range: DashboardRange;
    views: number;
    viewsDeltaPct: number;
    engagement: number;
    engagementDeltaPct: number;
    follows: number;
    followsDeltaPct: number;
    earningsCents: number;
    earningsDeltaPct: number;
  };
};

export function updateThoughtNote(note: string) {
  return api<{ thoughtNote: string | null; thoughtUpdatedAt: string | null }>("/api/v1/me/note", {
    method: "PUT",
    body: JSON.stringify({ note }),
  });
}

export function fetchDmNotes() {
  return api<DmNotesResponse>("/api/v1/messages/notes");
}

export function fetchCreatorDashboard(range: DashboardRange = "28d") {
  return api<CreatorDashboardResponse>("/api/v1/social/dashboard?range=" + encodeURIComponent(range));
}

export function formatZarFromCents(cents: number): string {
  const rands = (Number.isFinite(cents) ? cents : 0) / 100;
  return "R" + rands.toLocaleString("en-ZA", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function formatDeltaLabel(pct: number): { text: string; direction: "up" | "down" | "flat" } {
  const n = Number.isFinite(pct) ? Math.round(pct) : 0;
  if (n > 0) return { text: `↑ ${n}%`, direction: "up" };
  if (n < 0) return { text: `↓ ${Math.abs(n)}%`, direction: "down" };
  return { text: "0%", direction: "flat" };
}

export function reactionEmojiChar(code: string | null | undefined): string {
  switch ((code || "").toUpperCase()) {
    case "FIRE":
      return "🔥";
    case "CLAP":
      return "👏";
    case "LAUGH":
      return "😂";
    case "HYPE":
      return "🙌";
    case "HEART":
    default:
      return "❤️";
  }
}

export function isWithin24Hours(iso?: string | null, now = new Date()): boolean {
  if (!iso) return false;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return false;
  const diff = now.getTime() - d.getTime();
  return diff >= -60_000 && diff <= 24 * 60 * 60 * 1000;
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Compact Messenger-style timestamp: "14:20" today, "Wed" within 6 days, "15 Dec" older. */
export function formatCompactChatDate(iso?: string | null, now = new Date()): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  if (sameDay) {
    return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
  }
  const diffDays = Math.floor((now.getTime() - d.getTime()) / (24 * 60 * 60 * 1000));
  if (diffDays >= 0 && diffDays < 7) {
    return WEEKDAYS[d.getDay()];
  }
  return String(d.getDate()).padStart(2, "0") + " " + MONTHS[d.getMonth()];
}

export function ringStrokeDashoffset(value: number, target: number, radius = 34): {
  circumference: number;
  offset: number;
  ratio: number;
} {
  const circumference = 2 * Math.PI * radius;
  const safeTarget = Math.max(1, target);
  const ratio = Math.max(0, Math.min(1, (Number.isFinite(value) ? value : 0) / safeTarget));
  return {
    circumference,
    offset: circumference * (1 - ratio),
    ratio,
  };
}
