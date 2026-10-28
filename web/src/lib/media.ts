/** Client-side checks that mirror the API (the server re-checks the bytes and re-encodes). */
export const MAX_PHOTO_BYTES = 10 * 1024 * 1024;
export const PHOTO_TYPES = ["image/jpeg", "image/png"];

export function photoProblem(file: { type: string; size: number } | null | undefined): string | null {
  if (!file) return "Choose a photo to upload";
  if (!PHOTO_TYPES.includes(file.type.toLowerCase())) return "Please upload a JPG or PNG photo";
  if (file.size > MAX_PHOTO_BYTES) return "Photos must be 10 MB or smaller";
  return null;
}

/** Event posters: JPG, PNG or WebP up to 5 MB (the API re-checks the bytes, strips EXIF/GPS and resizes). */
export const MAX_POSTER_BYTES = 5 * 1024 * 1024;
export const POSTER_TYPES = ["image/jpeg", "image/png", "image/webp"];
/** Phone photos are often 8-12 MB; we shrink them in the browser first so they fit the limit and upload fast on mobile data. */
export const POSTER_SHRINK_EDGE = 2400;

export function posterProblem(file: { type: string; size: number } | null | undefined, { afterShrink = false } = {}): string | null {
  if (!file) return "Choose a poster to upload";
  const t = file.type.toLowerCase();
  if (t === "image/heic" || t === "image/heif") return "iPhone HEIC photos aren't supported yet. Choose \"Most Compatible\" in Camera settings, or upload a JPG, PNG or WebP.";
  if (!POSTER_TYPES.includes(t)) return "Please upload a JPG, PNG or WebP image";
  if (afterShrink && file.size > MAX_POSTER_BYTES) return "Posters must be 5 MB or smaller";
  return null;
}

/** Shrink in the browser when the file is over the limit or much larger than we'll ever show. */
export function shouldShrink(size: number, width: number, height: number): boolean {
  return size > MAX_POSTER_BYTES || Math.max(width, height) > POSTER_SHRINK_EDGE;
}

export function fitWithin(width: number, height: number, maxEdge: number): { width: number; height: number } {
  const s = Math.min(1, maxEdge / Math.max(width, height, 1));
  return { width: Math.max(1, Math.round(width * s)), height: Math.max(1, Math.round(height * s)) };
}

/** Event cards and the event page show posters as wide 16:9 banners, centre-cropped. */
export function aspectHint(width: number, height: number): { tone: "ok" | "warn"; text: string } {
  if (!width || !height) return { tone: "ok", text: "" };
  const r = width / height;
  if (Math.max(width, height) < 800) return { tone: "warn", text: `This image is small (${width} × ${height}). It may look blurry; 1600 × 900 or larger is best.` };
  if (r >= 1.6 && r <= 2.0) return { tone: "ok", text: `Great fit: ${width} × ${height}, close to the 16:9 banner shape.` };
  if (r < 1) return { tone: "warn", text: "Portrait poster: cards show the middle strip, so keep the title and date near the centre." };
  return { tone: "warn", text: "Not quite 16:9: the top and bottom or sides will be trimmed on cards. Keep key text inside the dotted guide." };
}

/** A pasted banner link must be https (or one of our own /api/v1/media paths). */
export function bannerLinkOk(url: string): boolean {
  const u = url.trim();
  if (!u) return true;
  return /^https:\/\/[^\s@]{4,690}$/i.test(u) || /^\/api\/v1\/media\/[\w/.-]+$/.test(u);
}

export type GalleryPhoto = { id: string; url: string; thumbUrl: string; caption: string; by: string; at: string };
export type Gallery = { photos: GalleryPhoto[]; open: boolean; canUpload: boolean; canRemove: boolean; max: number };
