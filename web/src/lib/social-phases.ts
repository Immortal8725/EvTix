import type { TickState } from "./chat-ticks";
import { api } from "./api";
import type { SocialProfile } from "./social";

export type ThreadStatus = "ACTIVE" | "REQUEST" | "DECLINED";
export type RsvpStatus = "GOING" | "INTERESTED" | "DECIDING";
export type CommunityCategory = "CITY" | "CAMPUS" | "INTEREST";
export type AttendanceVisibility = "PUBLIC" | "FRIENDS" | "CLOSE_FRIENDS";

export type PeerSummary = {
  userId: string;
  handle: string;
  displayName: string;
  avatarUrl?: string | null;
};

export type SharedEventCard = {
  id: string;
  kind?: "event" | "story";
  slug: string;
  title: string;
  venueName?: string | null;
  startDateTime?: string | null;
  bannerImageUrl?: string | null;
};

export type DmThreadSummary = {
  id: string;
  status: ThreadStatus;
  isIncomingRequest: boolean;
  peer: PeerSummary;
  lastMessage: string;
  updatedAt: string;
  unreadCount: number;
  /** True when the latest message in the thread was sent by me. */
  lastMessageMine?: boolean;
  /** Tick for my own latest message (DELIVERED or READ), null when the latest message is theirs. */
  lastMessageTick?: TickState | null;
};

export type DmMessage = {
  id: string;
  senderId: string;
  senderHandle: string;
  senderName: string;
  isMine: boolean;
  body: string;
  createdAt: string;
  sharedEvent?: SharedEventCard | null;
  readAt?: string | null;
  /** Outgoing tick state from the server: DELIVERED or READ. Null for incoming messages. */
  tickState?: TickState | null;
  /** Client-only: optimistic message not yet confirmed by the server (one tick). */
  pending?: boolean;
};

export type DmThreadDetail = {
  id: string;
  status: ThreadStatus;
  isIncomingRequest: boolean;
  peer: PeerSummary;
  messages: DmMessage[];
};

export type SquadSummary = {
  id: string;
  name: string;
  description: string;
  inviteCode: string;
  role: "OWNER" | "MEMBER";
  myRsvp: RsvpStatus;
  memberCount: number;
  goingCount: number;
  event?: SharedEventCard | null;
};

export type SquadMember = {
  userId: string;
  handle: string;
  displayName: string;
  avatarUrl?: string | null;
  role: "OWNER" | "MEMBER";
  rsvpStatus: RsvpStatus;
};

export type SquadPollOption = {
  id: string;
  label: string;
  eventId?: string | null;
  votes: number;
};

export type SquadPoll = {
  id: string;
  question: string;
  closed: boolean;
  createdAt: string;
  myOptionId?: string | null;
  totalVotes: number;
  options: SquadPollOption[];
};

export type SquadDetail = {
  id: string;
  name: string;
  description: string;
  inviteCode: string;
  creatorReferralCode?: string | null;
  myRsvp: RsvpStatus;
  event?: SharedEventCard | null;
  members: SquadMember[];
  messages: DmMessage[];
  polls: SquadPoll[];
};

export type SquadInvitePreview = {
  id: string;
  name: string;
  description: string;
  inviteCode: string;
  memberCount: number;
  event?: SharedEventCard | null;
};

export type CommunityItem = {
  id: string;
  slug: string;
  name: string;
  category: CommunityCategory;
  city: string;
  description: string;
  memberCount: number;
  postCount: number;
  joined: boolean;
};

export type CommunityPost = {
  id: string;
  body: string;
  createdAt: string;
  author: PeerSummary;
  event?: SharedEventCard | null;
};

export type CloseFriendItem = {
  userId: string;
  handle: string;
  displayName: string;
  avatarUrl?: string | null;
  isCloseFriend: boolean;
};

export type CloseFriendsState = {
  attendanceVisibility: AttendanceVisibility;
  closeFriends: CloseFriendItem[];
  mutualFriends: CloseFriendItem[];
};

export type ReactionNotification = {
  postId: string;
  emoji: string;
  postSnippet?: string;
  actorHandle: string;
  actorName: string;
  actorAvatar?: string | null;
  createdAt: string;
};

export type CommentNotification = {
  id: string;
  postId: string;
  commentSnippet: string;
  postSnippet?: string;
  actorHandle: string;
  actorName: string;
  actorAvatar?: string | null;
  createdAt: string;
};

export type MentionNotification = {
  id: string;
  sourceType: "REVIEW" | "STORY" | "COMMUNITY_POST" | "DM";
  sourceId: string;
  createdAt: string;
  authorHandle: string;
  authorName: string;
  authorAvatar?: string | null;
};

export type MentionToken =
  | { type: "text"; value: string }
  | { type: "mention"; value: string; handle: string };

const MENTION_RE = /(^|[^A-Za-z0-9._])@([a-zA-Z0-9](?:[a-zA-Z0-9._]{1,28}[a-zA-Z0-9]))/g;

/** Splits text into plain text and @handle mention tokens for safe React rendering. */
export function tokenizeMentions(text: string): MentionToken[] {
  if (!text) return [];
  const tokens: MentionToken[] = [];
  let cursor = 0;
  let match: RegExpExecArray | null;
  MENTION_RE.lastIndex = 0;
  while ((match = MENTION_RE.exec(text)) !== null) {
    const prefix = match[1] || "";
    const handle = match[2].toLowerCase();
    const start = match.index + prefix.length;
    if (handle.includes("..")) continue;
    if (start > cursor) {
      tokens.push({ type: "text", value: text.slice(cursor, start) });
    }
    tokens.push({ type: "mention", value: "@" + match[2], handle });
    cursor = start + 1 + match[2].length;
  }
  if (cursor < text.length) {
    tokens.push({ type: "text", value: text.slice(cursor) });
  }
  return tokens;
}

export function squadJoinUrl(code: string, origin = "https://www.azantix.co.za"): string {
  const clean = (code || "").trim().toUpperCase();
  const base = origin.replace(/\/+$/, "");
  return `${base}/squads/join/${encodeURIComponent(clean)}`;
}

export function rsvpLabel(status: RsvpStatus): string {
  if (status === "GOING") return "Going";
  if (status === "INTERESTED") return "Interested";
  return "Deciding";
}

export function visibilityLabel(v: AttendanceVisibility): string {
  if (v === "PUBLIC") return "Everyone";
  if (v === "CLOSE_FRIENDS") return "Close Friends";
  return "Friends";
}

export function categoryLabel(c: CommunityCategory): string {
  if (c === "CITY") return "City";
  if (c === "CAMPUS") return "Campus";
  return "Interest";
}

// ---- Phase 2: DMs ----
export function fetchDmThreads() {
  return api<{ active: DmThreadSummary[]; requests: DmThreadSummary[]; unreadCount: number }>("/api/v1/messages/threads");
}

export function startDmThread(handle: string) {
  return api<DmThreadDetail>("/api/v1/messages/threads", {
    method: "POST",
    body: JSON.stringify({ handle }),
  });
}

export function fetchDmThread(id: string) {
  return api<DmThreadDetail>("/api/v1/messages/threads/" + encodeURIComponent(id));
}

export function sendDmMessage(id: string, payload: { body?: string; sharedEventId?: string; sharedStoryEventId?: string }) {
  return api<DmThreadDetail>("/api/v1/messages/threads/" + encodeURIComponent(id), {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function acceptDmRequest(id: string) {
  return api<DmThreadDetail>("/api/v1/messages/threads/" + encodeURIComponent(id) + "/accept", { method: "POST" });
}

export function declineDmRequest(id: string) {
  return api<{ declined: boolean }>("/api/v1/messages/threads/" + encodeURIComponent(id) + "/decline", { method: "POST" });
}

// ---- Phase 3: Squads ----
export function fetchSquads() {
  return api<{ squads: SquadSummary[] }>("/api/v1/squads");
}

export function createSquad(payload: { name: string; description?: string; eventId?: string }) {
  return api<SquadDetail>("/api/v1/squads", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function fetchSquad(id: string) {
  return api<SquadDetail>("/api/v1/squads/" + encodeURIComponent(id));
}

export function inviteToSquad(id: string, handle: string) {
  return api<SquadDetail>("/api/v1/squads/" + encodeURIComponent(id) + "/invite", {
    method: "POST",
    body: JSON.stringify({ handle }),
  });
}

export function previewSquadInvite(code: string) {
  return api<SquadInvitePreview>("/api/v1/squads/join/" + encodeURIComponent(code));
}

export function joinSquadByCode(code: string) {
  return api<SquadDetail>("/api/v1/squads/join/" + encodeURIComponent(code), { method: "POST" });
}

export function updateSquadRsvp(id: string, status: RsvpStatus) {
  return api<{ squadId: string; rsvpStatus: RsvpStatus }>("/api/v1/squads/" + encodeURIComponent(id) + "/rsvp", {
    method: "PUT",
    body: JSON.stringify({ status }),
  });
}

export function postSquadMessage(id: string, payload: { body?: string; sharedEventId?: string }) {
  return api<{ messages: DmMessage[] }>("/api/v1/squads/" + encodeURIComponent(id) + "/messages", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function createSquadPoll(id: string, payload: { question: string; options: { label: string; eventId?: string }[] }) {
  return api<{ polls: SquadPoll[] }>("/api/v1/squads/" + encodeURIComponent(id) + "/polls", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function voteSquadPoll(id: string, pollId: string, optionId: string) {
  return api<{ polls: SquadPoll[] }>("/api/v1/squads/" + encodeURIComponent(id) + "/polls/" + encodeURIComponent(pollId) + "/vote", {
    method: "POST",
    body: JSON.stringify({ optionId }),
  });
}

// ---- Phase 4: Communities, Close Friends & Mentions ----
export function fetchCommunities(category?: string, q?: string) {
  const params = new URLSearchParams();
  if (category) params.set("category", category);
  if (q && q.trim()) params.set("q", q.trim());
  const qs = params.toString();
  return api<{ communities: CommunityItem[] }>("/api/v1/communities" + (qs ? "?" + qs : ""));
}

export function createCommunity(payload: { name: string; category: CommunityCategory; city?: string; description?: string }) {
  return api<CommunityItem>("/api/v1/communities", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function fetchCommunity(slug: string) {
  return api<CommunityItem>("/api/v1/communities/" + encodeURIComponent(slug));
}

export function joinCommunity(slug: string) {
  return api<CommunityItem>("/api/v1/communities/" + encodeURIComponent(slug) + "/join", { method: "POST" });
}

export function leaveCommunity(slug: string) {
  return api<CommunityItem>("/api/v1/communities/" + encodeURIComponent(slug) + "/join", { method: "DELETE" });
}

export function fetchCommunityPosts(slug: string) {
  return api<{ posts: CommunityPost[] }>("/api/v1/communities/" + encodeURIComponent(slug) + "/posts");
}

export function createCommunityPost(slug: string, payload: { body: string; eventId?: string }) {
  return api<{ posts: CommunityPost[] }>("/api/v1/communities/" + encodeURIComponent(slug) + "/posts", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function fetchCloseFriends() {
  return api<CloseFriendsState>("/api/v1/me/close-friends");
}

export function addCloseFriend(friendId: string) {
  return api<CloseFriendsState>("/api/v1/me/close-friends", {
    method: "POST",
    body: JSON.stringify({ friendId }),
  });
}

export function removeCloseFriend(friendId: string) {
  return api<CloseFriendsState>("/api/v1/me/close-friends/" + encodeURIComponent(friendId), { method: "DELETE" });
}

export function fetchSocialNotifications() {
  return api<{
    mentions: MentionNotification[];
    reactions?: ReactionNotification[];
    comments?: CommentNotification[];
  }>("/api/v1/me/social-notifications");
}

export function updateAttendanceVisibility(attendanceVisibility: AttendanceVisibility) {
  return api<SocialProfile>("/api/v1/me/profile", {
    method: "PUT",
    body: JSON.stringify({ attendanceVisibility }),
  });
}
