/** Follow organisers, artists and venues. Pure helpers (no React) so they can be unit tested. */

export type ProfileKind = "artist" | "organiser" | "venue";
export const PROFILE_KINDS: ProfileKind[] = ["artist", "organiser", "venue"];

export type WallPost = {
  id: string;
  source: "youtube" | "tiktok" | "instagram" | "upload" | "update";
  embedUrl?: string;
  watchUrl?: string;
  videoUrl?: string;
  posterUrl?: string;
  durationSeconds?: number;
  caption?: string;
  createdAt?: string;
  event?: { slug: string; title: string };
};

export type ProfileEvent = {
  id: string;
  slug: string;
  title: string;
  startDateTime: string;
  venueName?: string;
  city?: string;
  bannerImageUrl?: string;
};

export type Profile = {
  kind: ProfileKind;
  id: string;
  slug: string;
  name: string;
  photoUrl?: string;
  bio?: string;
  city?: string;
  verified: boolean;
  genres: string[];
  socials: Record<string, string>;
  followerCount: number;
  organiserAverageRating?: number | null;
  organiserRatingCount?: number | null;
  following?: boolean;
  canPost?: boolean;
  events: ProfileEvent[];
  wall: WallPost[];
};

export const KIND_LABEL: Record<ProfileKind, string> = { artist: "Artist", organiser: "Organiser", venue: "Venue" };

export function isKind(k: string): k is ProfileKind {
  return (PROFILE_KINDS as string[]).includes(k);
}

/** Public page path. Organisers live at /organiser/{slug}; the old /o/{slug} page stays. */
export function profilePath(kind: ProfileKind, slug: string) {
  return `/${kind}/${encodeURIComponent(slug)}`;
}

/**
 * Sitemap helper: absolute URLs for every public profile, used by app/sitemap.ts.
 * Rows come from GET /api/v1/profiles/sitemap.
 */
export function profileSitemapUrls(rows: Array<{ kind: string; slug: string | null }>, origin: string) {
  const base = origin.replace(/\/$/, "");
  const seen = new Set<string>();
  const out: string[] = [];
  for (const r of rows) {
    const kind = r.kind === "organizer" ? "organiser" : r.kind;
    if (!r.slug || !isKind(kind)) continue;
    const url = base + profilePath(kind, r.slug);
    if (!seen.has(url)) {
      seen.add(url);
      out.push(url);
    }
  }
  return out;
}

export async function fetchProfileSitemapUrls(origin: string, apiBase = process.env.API_INTERNAL_URL || "http://127.0.0.1:18080") {
  try {
    const res = await fetch(`${apiBase}/api/v1/profiles/sitemap`, { next: { revalidate: 3600 } } as RequestInit);
    if (!res.ok) return [];
    return profileSitemapUrls(await res.json(), origin);
  } catch {
    return [];
  }
}

const EMBED_PREFIXES = [
  "https://www.youtube-nocookie.com/embed/",
  "https://www.tiktok.com/player/v1/",
  "https://www.instagram.com/reel/",
];

/** Defence in depth: only iframe the privacy-friendly players the API builds. */
export function safeEmbed(url?: string) {
  if (!url) return null;
  if (!EMBED_PREFIXES.some((p) => url.startsWith(p))) return null;
  if (/["'<>\s]/.test(url)) return null;
  return url;
}

/** Quick client check before upload; the API checks the bytes again. */
export const WALL_MAX_BYTES = 50 * 1024 * 1024;
export const WALL_MAX_SECONDS = 60;
export function checkUpload(file: { type: string; size: number }, seconds: number | null) {
  if (!["video/mp4", "video/webm"].includes(file.type)) return "Use an MP4 or WebM video";
  if (file.size > WALL_MAX_BYTES) return "Videos can be at most 50 MB";
  if (seconds != null && seconds > WALL_MAX_SECONDS) return "Trim the video to 60 seconds or less";
  return null;
}

/** The embeddable 'Follow on Azantix' button: a plain link (no script, no tracking). */
export function followButtonSnippet(kind: ProfileKind, slug: string, name: string, origin: string) {
  const href = `${origin.replace(/\/$/, "")}${profilePath(kind, slug)}?utm_source=follow_button`;
  const label = `Follow ${name} on Azantix`.replace(/[<>&"]/g, "");
  return `<a href="${href}" target="_blank" rel="noopener" style="display:inline-block;padding:10px 18px;border-radius:999px;background:#d4a23a;color:#111;font:600 14px system-ui,sans-serif;text-decoration:none">${label}</a>`;
}

export function shareText(p: { name: string; kind: ProfileKind }, url: string) {
  return `Follow ${p.name} on Azantix to hear first about their next events.\n${url}`;
}

export function followersLabel(n: number) {
  return n === 1 ? "1 follower" : `${n.toLocaleString("en-ZA")} followers`;
}

/** Points for a small SVG growth line. */
export function growthPath(days: Array<{ total: number }>, w: number, h: number) {
  if (!days.length) return "";
  const max = Math.max(1, ...days.map((d) => d.total));
  const step = days.length > 1 ? w / (days.length - 1) : 0;
  return days.map((d, i) => `${i ? "L" : "M"}${(i * step).toFixed(1)},${(h - (d.total / max) * h).toFixed(1)}`).join(" ");
}

export type AlertSettings = {
  inapp: boolean;
  email: boolean;
  sms: boolean;
  whatsapp: boolean;
  nearOnly: boolean;
  radiusKm?: number;
  lat?: number;
  lng?: number;
};
