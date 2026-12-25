/**
 * Shared rules for the Azantix full-screen New post composer and the Home "What's on your mind?" strip.
 * Pure helpers so they can be unit tested without a browser.
 */

export const OPEN_COMPOSER_EVENT = "azantix:open-composer";

export type ComposerIntent = "write" | "gallery";

export type OpenComposerDetail = { intent?: ComposerIntent };

export const POST_FEELINGS: { label: string; emoji: string }[] = [
  { label: "Celebrating", emoji: "🎉" },
  { label: "Vibing", emoji: "🎶" },
  { label: "Excited", emoji: "🤩" },
  { label: "Grateful", emoji: "🙏" },
  { label: "Attending", emoji: "🎟️" },
  { label: "Performing", emoji: "🎤" },
  { label: "Chilling", emoji: "😎" },
  { label: "Inspired", emoji: "💡" },
  { label: "Travelling", emoji: "✈️" },
  { label: "Blessed", emoji: "✨" },
];

export type BackgroundStyle = "gold-obsidian" | "sunset" | "royal" | "emerald" | "crimson";

export type BackgroundOption = {
  key: BackgroundStyle;
  label: string;
  /** CSS background for the text-post card. */
  background: string;
  /** Text colour that stays readable on the background in both Azantix modes. */
  color: string;
};

export const POST_BACKGROUNDS: BackgroundOption[] = [
  {
    key: "gold-obsidian",
    label: "Azantix Gold",
    background: "radial-gradient(120% 90% at 85% 0%, rgba(242, 201, 76, 0.55), transparent 60%), linear-gradient(145deg, #0b0b0d 0%, #1c1708 55%, #8a6a12 100%)",
    color: "#f8e7a8",
  },
  {
    key: "sunset",
    label: "Sunset Amber",
    background: "linear-gradient(145deg, #f59e0b 0%, #ea580c 55%, #9a3412 100%)",
    color: "#fff7ed",
  },
  {
    key: "royal",
    label: "Royal Indigo",
    background: "linear-gradient(145deg, #4338ca 0%, #312e81 55%, #1e1b4b 100%)",
    color: "#eef2ff",
  },
  {
    key: "emerald",
    label: "Emerald Night",
    background: "linear-gradient(145deg, #047857 0%, #064e3b 55%, #022c22 100%)",
    color: "#ecfdf5",
  },
  {
    key: "crimson",
    label: "Crimson Velvet",
    background: "linear-gradient(145deg, #be123c 0%, #881337 55%, #4c0519 100%)",
    color: "#fff1f2",
  },
];

export const POST_MAX_CHARS = 1500;
export const MAX_TAGGED_PEOPLE = 10;

export const SA_CITIES = [
  "Pretoria",
  "Johannesburg",
  "Soweto",
  "Cape Town",
  "Durban",
  "Gqeberha",
  "Bloemfontein",
  "Polokwane",
  "Mbombela",
  "Rustenburg",
  "Mahikeng",
  "Kimberley",
  "East London",
  "Tzaneen",
  "Thohoyandou",
];

/** Looks up a background style; unknown or missing keys (e.g. from a newer server) return null. */
export function backgroundOption(key: string | null | undefined): BackgroundOption | null {
  if (!key) return null;
  return POST_BACKGROUNDS.find((b) => b.key === key) ?? null;
}

export function feelingEmoji(label: string | null | undefined): string {
  if (!label) return "";
  return POST_FEELINGS.find((f) => f.label.toLowerCase() === label.trim().toLowerCase())?.emoji ?? "🙂";
}

/** A background card is only shown for text-only posts. */
export function showsBackgroundCard(post: { backgroundStyle?: string | null; imageUrl?: string | null; caption?: string | null }): boolean {
  return !!backgroundOption(post.backgroundStyle) && !post.imageUrl?.trim() && !!post.caption?.trim();
}

export function canPublishPost(input: { caption: string; imageUrl: string; photoBusy: boolean; signedIn: boolean }): boolean {
  if (!input.signedIn || input.photoBusy) return false;
  return input.caption.trim().length > 0 || input.imageUrl.trim().length > 0;
}

export function normaliseHandle(raw: string): string {
  return raw.trim().replace(/^@+/, "").toLowerCase();
}

export function addTaggedHandle(current: string[], raw: string): string[] {
  const h = normaliseHandle(raw);
  if (!h || current.includes(h) || current.length >= MAX_TAGGED_PEOPLE) return current;
  return [...current, h];
}

/** "feeling Excited" / "with @a and @b" line pieces for the author row. */
export function taggedSummary(handles: string[] | null | undefined): { shown: string[]; extra: number } {
  const list = (handles || []).filter(Boolean);
  if (list.length <= 2) return { shown: list, extra: 0 };
  return { shown: list.slice(0, 2), extra: list.length - 2 };
}

export function initialsFor(name: string | null | undefined): string {
  const parts = (name || "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "A";
  if (parts.length === 1) return parts[0].slice(0, 1).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function openPostComposer(detail: OpenComposerDetail = {}): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<OpenComposerDetail>(OPEN_COMPOSER_EVENT, { detail }));
}

export function signInHref(next = "/"): string {
  return "/login?next=" + encodeURIComponent(next);
}
