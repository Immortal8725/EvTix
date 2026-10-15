/** Client-side checks that mirror the API (the server re-checks the bytes and re-encodes). */
export const MAX_PHOTO_BYTES = 10 * 1024 * 1024;
export const PHOTO_TYPES = ["image/jpeg", "image/png"];

export function photoProblem(file: { type: string; size: number } | null | undefined): string | null {
  if (!file) return "Choose a photo to upload";
  if (!PHOTO_TYPES.includes(file.type.toLowerCase())) return "Please upload a JPG or PNG photo";
  if (file.size > MAX_PHOTO_BYTES) return "Photos must be 10 MB or smaller";
  return null;
}

/** A pasted banner link must be https (or one of our own /api/v1/media paths). */
export function bannerLinkOk(url: string): boolean {
  const u = url.trim();
  if (!u) return true;
  return /^https:\/\/[^\s@]{4,690}$/i.test(u) || /^\/api\/v1\/media\/[\w/.-]+$/.test(u);
}

export type GalleryPhoto = { id: string; url: string; thumbUrl: string; caption: string; by: string; at: string };
export type Gallery = { photos: GalleryPhoto[]; open: boolean; canUpload: boolean; canRemove: boolean; max: number };
