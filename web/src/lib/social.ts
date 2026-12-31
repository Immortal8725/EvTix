import { api } from "./api";

export type FollowStatus = "NONE" | "PENDING" | "ACCEPTED";

export type SocialProfile = {
  userId: string;
  handle: string;
  displayName: string;
  bio: string;
  avatarUrl?: string | null;
  coverUrl?: string | null;
  thoughtNote?: string | null;
  thoughtUpdatedAt?: string | null;
  hometown?: string | null;
  workTitle?: string | null;
  isPrivate: boolean;
  followerCount: number;
  followingCount: number;
  friendCount: number;
  followStatus: FollowStatus;
  followsYou: boolean;
  isFriend: boolean;
  isSelf: boolean;
  canViewDetails: boolean;
  pendingRequestCount?: number;
};

export type FollowRelationship = {
  handle: string;
  followStatus: FollowStatus;
  followsYou: boolean;
  isFriend: boolean;
  followerCount: number;
  followingCount: number;
};

export type FollowRequestItem = {
  userId: string;
  handle: string;
  displayName: string;
  bio?: string;
  avatarUrl?: string | null;
  isPrivate: boolean;
  followStatus: FollowStatus;
  createdAt?: string;
};

export type FollowNotificationItem = {
  userId: string;
  handle: string;
  displayName: string;
  avatarUrl?: string | null;
  isPrivate: boolean;
  followStatus: FollowStatus;
  isFriend: boolean;
  createdAt?: string;
};

export type ConnectionList = {
  privateAccount: boolean;
  users: SocialProfile[];
  total: number;
};

const HANDLE_RE = /^[a-z0-9](?:[a-z0-9._]{1,28}[a-z0-9])$/;
const RESERVED_HANDLES = new Set([
  "admin", "support", "azantix", "help", "explore", "tickets", "login",
  "events", "account", "api", "u", "o", "v", "me", "search",
  "following", "followers", "notifications", "settings", "staff",
  "organiser", "organizer", "artist", "venue", "blog", "resale",
  "campus", "invite", "privacy", "terms", "status", "scanner", "door",
]);

export function normalizeHandle(raw: string): string {
  let s = (raw || "").trim();
  while (s.startsWith("@")) s = s.slice(1).trim();
  return s.toLowerCase();
}

export function validateHandleInput(raw: string): string | null {
  const h = normalizeHandle(raw);
  if (h.length < 3 || h.length > 30) return "Handle must be between 3 and 30 characters.";
  if (!HANDLE_RE.test(h) || h.includes("..")) return "Use lowercase letters, numbers, dots and underscores only.";
  if (RESERVED_HANDLES.has(h)) return "That handle is reserved. Please choose another.";
  return null;
}

export function publicProfileUrl(handle: string, origin = "https://www.azantix.co.za"): string {
  const clean = normalizeHandle(handle);
  const base = origin.replace(/\/+$/, "");
  return clean ? `${base}/u/${encodeURIComponent(clean)}` : `${base}/`;
}

export function followButtonLabel(status: FollowStatus, followsYou: boolean, isFriend: boolean): string {
  if (isFriend) return "Friends";
  if (status === "ACCEPTED") return "Following";
  if (status === "PENDING") return "Requested";
  if (followsYou) return "Follow back";
  return "Follow";
}

export async function compressAvatarFile(file: File, size = 256): Promise<string> {
  // Android camera shots can arrive with an empty MIME type, so only refuse files that declare a non-image type.
  const declared = (file.type || "").toLowerCase();
  if (declared && !declared.startsWith("image/") && declared !== "application/octet-stream") {
    throw new Error("Please choose an image file.");
  }
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error("That photo could not be opened. Try taking it again, or pick a JPG, PNG or WebP.");
  }
  try {
    const side = Math.min(bitmap.width, bitmap.height);
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Could not process image.");
    ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, size, size);
    return canvas.toDataURL("image/jpeg", 0.85);
  } finally {
    bitmap.close();
  }
}

export function fetchMyProfile() {
  return api<SocialProfile>("/api/v1/me/profile");
}

export function updateMyProfile(payload: {
  handle?: string;
  displayName?: string;
  bio?: string;
  avatarUrl?: string | null;
  clearAvatar?: boolean;
  coverUrl?: string | null;
  clearCover?: boolean;
  hometown?: string | null;
  workTitle?: string | null;
  isPrivate?: boolean;
}) {
  return api<SocialProfile>("/api/v1/me/profile", {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export function fetchPublicProfile(handle: string) {
  return api<SocialProfile>("/api/v1/users/" + encodeURIComponent(normalizeHandle(handle)));
}

export function searchPeople(q: string, limit = 24, all = false) {
  const params = new URLSearchParams();
  if (q.trim()) params.set("q", q.trim());
  params.set("limit", String(limit));
  if (all) params.set("all", "true");
  return api<{ people: SocialProfile[]; query: string }>("/api/v1/users/search?" + params.toString());
}

export function followUser(handle: string) {
  return api<FollowRelationship>("/api/v1/users/" + encodeURIComponent(normalizeHandle(handle)) + "/follow", {
    method: "POST",
  });
}

export function unfollowUser(handle: string) {
  return api<FollowRelationship>("/api/v1/users/" + encodeURIComponent(normalizeHandle(handle)) + "/follow", {
    method: "DELETE",
  });
}

export function fetchFollowRequests() {
  return api<{ requests: FollowRequestItem[] }>("/api/v1/me/follow-requests");
}

export function fetchFollowNotifications() {
  return api<{ followers: FollowNotificationItem[] }>("/api/v1/me/follow-notifications");
}

export function acceptFollowRequest(followerId: string) {
  return api<{ accepted: boolean; followerId: string; isFriend: boolean }>(
    "/api/v1/me/follow-requests/" + encodeURIComponent(followerId) + "/accept",
    { method: "POST" },
  );
}

export function declineFollowRequest(followerId: string) {
  return api<{ declined: boolean; followerId: string }>(
    "/api/v1/me/follow-requests/" + encodeURIComponent(followerId) + "/decline",
    { method: "POST" },
  );
}

export function fetchFollowers(handle: string) {
  return api<ConnectionList>("/api/v1/users/" + encodeURIComponent(normalizeHandle(handle)) + "/followers");
}

export function fetchFollowing(handle: string) {
  return api<ConnectionList>("/api/v1/users/" + encodeURIComponent(normalizeHandle(handle)) + "/following");
}
