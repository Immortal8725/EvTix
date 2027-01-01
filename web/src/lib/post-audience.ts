import { api } from "@/lib/api";

export type PostAudience = "PUBLIC" | "FOLLOWERS" | "CLOSE_FRIENDS" | "ONLY_SHOW" | "DONT_SHOW" | "ONLY_ME";

export type AudienceChoice = { audience: PostAudience; userIds: string[]; setAsDefault?: boolean };

export type AudiencePerson = { id: string; handle: string | null; name: string | null; avatarUrl: string | null };

export const AUDIENCE_OPTIONS: { value: PostAudience; label: string; hint: string }[] = [
  { value: "PUBLIC", label: "Public", hint: "Anyone on or off Azantix" },
  { value: "FOLLOWERS", label: "Followers", hint: "People who follow you" },
  { value: "CLOSE_FRIENDS", label: "Close Friends", hint: "Only people on your Close Friends list" },
  { value: "ONLY_SHOW", label: "Only show to…", hint: "Only the people you pick" },
  { value: "DONT_SHOW", label: "Don't show to…", hint: "Everyone except the people you pick" },
  { value: "ONLY_ME", label: "Only me", hint: "Only you can see this post" },
];

export function audienceLabel(a: string | null | undefined): string {
  return AUDIENCE_OPTIONS.find((o) => o.value === a)?.label.replace("…", "") ?? "Public";
}

export function needsPeople(a: PostAudience): boolean {
  return a === "ONLY_SHOW" || a === "DONT_SHOW";
}

export async function getAudienceSettings(): Promise<{ defaultAudience: PostAudience; defaultAudienceUserIds: string[] }> {
  return api("/api/v1/me/post-audience");
}

export async function saveDefaultAudience(choice: AudienceChoice): Promise<void> {
  await api("/api/v1/me/post-audience/default", { method: "PUT", body: JSON.stringify({ audience: choice.audience, userIds: choice.userIds }) });
}

export async function changePostAudience(postId: string, choice: AudienceChoice): Promise<void> {
  await api("/api/v1/posts/" + encodeURIComponent(postId) + "/audience", {
    method: "PUT",
    body: JSON.stringify({ audience: choice.audience, userIds: choice.userIds, setAsDefault: !!choice.setAsDefault }),
  });
}

export async function getCloseFriends(): Promise<{ close: AudiencePerson[]; mutuals: AudiencePerson[] }> {
  const r = await api<{ closeFriends?: Record<string, unknown>[]; mutualFriends?: Record<string, unknown>[] }>("/api/v1/me/close-friends");
  const map = (p: Record<string, unknown>): AudiencePerson => ({
    id: String(p.userId ?? p.id ?? ""),
    handle: (p.handle as string) ?? null,
    name: (p.displayName as string) ?? (p.name as string) ?? null,
    avatarUrl: (p.avatarUrl as string) ?? null,
  });
  return { close: (r.closeFriends ?? []).map(map), mutuals: (r.mutualFriends ?? []).map(map) };
}

export async function addCloseFriend(id: string): Promise<void> {
  await api("/api/v1/me/close-friends", { method: "POST", body: JSON.stringify({ friendId: id }) });
}

export async function removeCloseFriend(id: string): Promise<void> {
  await api("/api/v1/me/close-friends/" + encodeURIComponent(id), { method: "DELETE" });
}

export async function searchAudiencePeople(q: string): Promise<AudiencePerson[]> {
  const r = await api<{ people?: Record<string, unknown>[] }>("/api/v1/users/search?limit=24&q=" + encodeURIComponent(q));
  return (r.people ?? []).map((p) => ({
    id: String(p.userId ?? p.id ?? ""),
    handle: (p.handle as string) ?? null,
    name: (p.displayName as string) ?? (p.name as string) ?? null,
    avatarUrl: (p.avatarUrl as string) ?? null,
  })).filter((p) => p.id);
}
