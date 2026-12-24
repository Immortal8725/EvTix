/** Client-side helpers for the Azantix photo picker (posts, shop logo/cover, menu & service item photos). */

/** Upload route for any signed-in member (posts, shops). The API re-checks the bytes, strips EXIF/GPS and resizes. */
export const PHOTO_UPLOAD_PATH = "/api/v1/uploads/image";
/** What the API accepts after the browser has compressed the photo. */
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
/** Phone photos straight from the camera can be big; anything past this is refused before we try to open it. */
export const MAX_SOURCE_BYTES = 30 * 1024 * 1024;
/** Longest edge after browser compression: crisp on retina phones, small enough for SA mobile data. */
export const PHOTO_MAX_EDGE = 1400;
export const PHOTO_JPEG_QUALITY = 0.82;

const OK_TYPES = ["image/jpeg", "image/jpg", "image/png", "image/webp", "image/gif"];
const EXT_TYPES: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
};

/** Some Android file pickers send an empty MIME type; fall back to the file extension. */
export function effectiveImageType(file: { type?: string; name?: string }): string {
  const t = (file.type || "").toLowerCase();
  if (t) return t;
  const ext = (file.name || "").toLowerCase().split(".").pop() || "";
  return EXT_TYPES[ext] || "";
}

/** Why a chosen file can't be used, or null when it looks like a supported photo. */
export function photoFileProblem(file: { type?: string; name?: string; size: number } | null | undefined): string | null {
  if (!file) return "Choose a photo from your gallery or files";
  const t = effectiveImageType(file);
  if (t === "image/heic" || t === "image/heif") {
    return "iPhone HEIC photos aren't supported yet. Choose \"Most Compatible\" in Camera settings, or pick a JPG or PNG.";
  }
  if (!OK_TYPES.includes(t)) return "Please choose a photo (JPG, PNG, WebP or GIF)";
  if (file.size > MAX_SOURCE_BYTES) return "That photo is very large. Please choose one under 30 MB.";
  return null;
}

/** Size to draw at: keeps aspect ratio and never enlarges. */
export function scaledSize(width: number, height: number, maxEdge = PHOTO_MAX_EDGE): { width: number; height: number } {
  const s = Math.min(1, maxEdge / Math.max(width, height, 1));
  return { width: Math.max(1, Math.round(width * s)), height: Math.max(1, Math.round(height * s)) };
}

/** Small JPG/PNG/WebP photos that are already web-sized go up untouched (keeps PNG sharpness). GIF is always converted. */
export function canUploadAsIs(file: { type?: string; name?: string; size: number }, width: number, height: number): boolean {
  const t = effectiveImageType(file);
  if (t !== "image/jpeg" && t !== "image/jpg" && t !== "image/png" && t !== "image/webp") return false;
  return file.size <= 600 * 1024 && Math.max(width, height) <= PHOTO_MAX_EDGE;
}

/** Output file name for the compressed JPEG. */
export function jpegName(name: string | undefined): string {
  const base = (name || "photo").replace(/\.[\w]+$/, "").replace(/[^\w-]+/g, "-").slice(0, 60) || "photo";
  return base + ".jpg";
}

/** A pasted image link must be https:// (or one of our own uploaded /api/v1/media/ photos). Blank is fine. */
export function imageLinkOk(url: string): boolean {
  const u = url.trim();
  if (!u) return true;
  return /^https:\/\/[^\s@<>"]{4,990}$/i.test(u) || /^\/api\/v1\/media\/[\w/.-]{10,200}$/.test(u);
}

/** True when the current value came from a pasted outside link rather than a device upload. */
export function isPastedLink(url: string): boolean {
  const u = url.trim();
  return /^https?:\/\//i.test(u) && !u.includes("/api/v1/media/") && !u.includes("/storage/v1/object/public/");
}

/** Attributes of the hidden inputs behind the picker's buttons. */
export const GALLERY_INPUT_ATTRS = { type: "file", accept: "image/*" } as const;
/** The camera input asks phones to open the rear camera straight away; desktops fall back to a file dialog. */
export const CAMERA_INPUT_ATTRS = { type: "file", accept: "image/*", capture: "environment" } as const;
export const CHOOSE_PHOTO_LABEL = "Choose photo";
export const TAKE_PHOTO_LABEL = "Take photo";
