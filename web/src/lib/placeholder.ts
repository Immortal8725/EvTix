/**
 * Branded image placeholders for events and tickets with no photo.
 * Same rules as mobile/flutter/lib/logic/placeholder.dart: keep them in step.
 */

/** Number of on-brand tints (ph-0 … ph-5 in globals.css). */
export const PLACEHOLDER_TINTS = 6;

/** FNV-1a hash of the trimmed, lower-cased title: stable across web, app and server renders. */
export function titleHash(title: string): number {
  let h = 0x811c9dc5;
  const s = String(title || "").trim().toLowerCase();
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/** Which tint an event gets. The same title always gets the same tint. */
export function placeholderTint(title: string): number {
  return titleHash(title) % PLACEHOLDER_TINTS;
}

const SKIP = new Set(["the", "a", "an", "and", "of", "at", "in", "on", "for", "&", "-", "—", "–", "x"]);

/** Up to two initials from the main words: "Amapiano After Dark" → "AA", "The Jazz Picnic" → "JP". */
export function placeholderInitials(title: string): string {
  const words = String(title || "")
    .split(/[\s\-—–:|/]+/)
    .map((w) => w.replace(/[^\p{L}\p{N}]/gu, ""))
    .filter(Boolean);
  const main = words.filter((w) => !SKIP.has(w.toLowerCase()));
  const pick = (main.length ? main : words).slice(0, 2);
  const out = pick.map((w) => w[0]!.toUpperCase()).join("");
  return out || "A";
}

/** Alt text: plain words, says there's no photo so screen readers don't expect one. */
export function placeholderAlt(title: string): string {
  const t = String(title || "").trim();
  return t ? `${t}: no photo yet, Azantix placeholder` : "Azantix event, no photo yet";
}
