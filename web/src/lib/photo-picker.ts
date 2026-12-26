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

/** File extension in lower case, or "" when the name has none (Android camera files are often "1000012345" or "image"). */
export function fileExtension(name: string | undefined): string {
  const n = (name || "").toLowerCase().trim();
  const dot = n.lastIndexOf(".");
  if (dot < 0 || dot === n.length - 1) return "";
  return n.slice(dot + 1);
}

const UNKNOWN_TYPES = ["", "application/octet-stream", "binary/octet-stream", "application/binary"];

/** Some Android cameras and file pickers send an empty (or generic) MIME type; fall back to the file extension. */
export function effectiveImageType(file: { type?: string; name?: string }): string {
  const t = (file.type || "").toLowerCase().trim();
  if (t && !UNKNOWN_TYPES.includes(t)) return t;
  const ext = fileExtension(file.name);
  return EXT_TYPES[ext] || (ext === "heic" || ext === "heif" ? "image/" + ext : "");
}

/** Extensions that are clearly not photos, used when the phone sends no MIME type. */
const NON_IMAGE_EXT = new Set([
  "pdf", "mp4", "mov", "m4v", "webm", "mkv", "avi", "3gp", "txt", "doc", "docx", "xls", "xlsx", "ppt", "pptx",
  "zip", "rar", "csv", "json", "svg", "mp3", "wav", "m4a", "aac", "ogg", "apk", "html", "htm",
]);

export const HEIC_PHOTO_MESSAGE =
  'This HEIC photo could not be opened. Choose "Most Compatible" in your camera settings, or pick a JPG or PNG.';
export const PHOTO_OPEN_FAILED_MESSAGE = "That photo could not be opened. Try taking it again, or pick a JPG, PNG or WebP.";
export const NOT_A_PHOTO_MESSAGE = "Please choose a photo (JPG, PNG, WebP or GIF)";

/** True for HEIC/HEIF by MIME type or extension (iPhone photos). */
export function isHeicPhoto(file: { type?: string; name?: string }): boolean {
  const t = effectiveImageType(file);
  if (t === "image/heic" || t === "image/heif" || t === "image/heic-sequence" || t === "image/heif-sequence") return true;
  const ext = fileExtension(file.name);
  return ext === "heic" || ext === "heif";
}

/**
 * Why a chosen file can't be used, or null when it looks like a supported photo.
 * Android Chrome / Samsung camera shots can arrive with an empty MIME type and no extension, so an unknown type is
 * allowed through: preparePhoto() decodes the actual bytes and reports a clear error only if they are not an image.
 * HEIC/HEIF is also allowed through, because browsers that can decode it (Safari) get it transcoded to JPEG.
 */
export function photoFileProblem(file: { type?: string; name?: string; size: number } | null | undefined): string | null {
  if (!file) return "Choose a photo from your gallery or files";
  const t = effectiveImageType(file);
  if (file.size <= 0) return "That photo looks empty. Please take or choose it again.";
  if (!isHeicPhoto(file)) {
    if (!t) {
      // Unknown type: only refuse names that are clearly another kind of file.
      if (NON_IMAGE_EXT.has(fileExtension(file.name))) return NOT_A_PHOTO_MESSAGE;
    } else if (!OK_TYPES.includes(t)) {
      // Other image formats the browser may decode (BMP, AVIF…) are fine; anything that is not an image is refused.
      const decodableImage = t.startsWith("image/") && t !== "image/svg+xml";
      if (!decodableImage) return NOT_A_PHOTO_MESSAGE;
    }
  }
  if (file.size > MAX_SOURCE_BYTES) return "That photo is very large. Please choose one under 30 MB.";
  return null;
}

/** Clear message for a photo the browser could not decode. */
export function photoDecodeError(file: { type?: string; name?: string }): string {
  return isHeicPhoto(file) ? HEIC_PHOTO_MESSAGE : PHOTO_OPEN_FAILED_MESSAGE;
}

/**
 * Reads the picked file from a change event and clears the input on the next tick, so choosing the same photo again
 * still fires. Some Android Chrome / WebView versions drop the camera file's blob handle when the input is cleared
 * synchronously, before the photo has been read.
 */
export function takePickedFile(input: HTMLInputElement): File | undefined {
  const file = input.files?.[0];
  setTimeout(() => {
    try {
      input.value = "";
    } catch {
      /* ignore */
    }
  }, 0);
  return file;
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

export type PreparedPhoto = { blob: Blob; name: string };

/** Sniff the real image format from the first bytes (JPEG, PNG, WebP, GIF or HEIC), or "" when unknown. */
export function sniffImageBytes(bytes: Uint8Array): "jpeg" | "png" | "webp" | "gif" | "heic" | "" {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpeg";
  if (bytes.length >= 4 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "png";
  if (
    bytes.length >= 12 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  ) return "webp";
  if (bytes.length >= 4 && bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) return "gif";
  if (bytes.length >= 12 && bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70) return "heic";
  return "";
}

async function sniffFile(file: Blob): Promise<ReturnType<typeof sniffImageBytes>> {
  try {
    return sniffImageBytes(new Uint8Array(await file.slice(0, 16).arrayBuffer()));
  } catch {
    return "";
  }
}

type Decoded = { source: CanvasImageSource; width: number; height: number; release: () => void };

async function decodePhoto(file: Blob): Promise<Decoded> {
  if (typeof createImageBitmap === "function") {
    let bitmap: ImageBitmap | null = null;
    try {
      bitmap = await createImageBitmap(file, { imageOrientation: "from-image" } as ImageBitmapOptions);
    } catch {
      try {
        bitmap = await createImageBitmap(file);
      } catch {
        bitmap = null;
      }
    }
    if (bitmap && bitmap.width > 0 && bitmap.height > 0) {
      const b = bitmap;
      return { source: b, width: b.width, height: b.height, release: () => b.close() };
    }
    bitmap?.close();
  }
  // Fallback: <img> + object URL (older browsers, or formats createImageBitmap refuses).
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error(PHOTO_OPEN_FAILED_MESSAGE));
      el.src = url;
    });
    if (!img.naturalWidth || !img.naturalHeight) throw new Error(PHOTO_OPEN_FAILED_MESSAGE);
    return { source: img, width: img.naturalWidth, height: img.naturalHeight, release: () => URL.revokeObjectURL(url) };
  } catch (e) {
    URL.revokeObjectURL(url);
    throw e;
  }
}

function canvasBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> {
  return new Promise((res) => {
    try {
      canvas.toBlob(res, "image/jpeg", quality);
    } catch {
      res(null);
    }
  });
}

/**
 * Prepares any picked or camera photo for upload: decodes it (createImageBitmap, falling back to <img>), downscales
 * high-megapixel phone shots to a 1400 px long edge on a canvas and re-encodes as JPEG (which also drops EXIF/GPS).
 * If the browser cannot resize the photo but the original is a JPG/PNG/WebP within the 5 MB upload limit, the
 * original is uploaded instead of stalling. Throws a clear, user-facing error when the photo cannot be used.
 */
export async function preparePhoto(file: File): Promise<PreparedPhoto> {
  let decoded: Decoded;
  try {
    decoded = await decodePhoto(file);
  } catch {
    throw new Error(photoDecodeError(file));
  }
  const sniffed = await sniffFile(file);
  const serverSafeOriginal =
    file.size <= MAX_UPLOAD_BYTES && (sniffed === "jpeg" || sniffed === "png" || sniffed === "webp");
  const fallback = (): PreparedPhoto => {
    if (serverSafeOriginal) return { blob: file, name: file.name || "photo.jpg" };
    if (file.size > MAX_UPLOAD_BYTES) {
      throw new Error("That photo could not be resized on this device and is over 5 MB. Please choose a smaller photo.");
    }
    throw new Error(photoDecodeError(file));
  };
  try {
    const declared = effectiveImageType(file);
    const knownWeb = declared === "image/jpeg" || declared === "image/jpg" || declared === "image/png" || declared === "image/webp";
    if (knownWeb && sniffed !== "heic" && canUploadAsIs(file, decoded.width, decoded.height)) {
      return { blob: file, name: file.name || "photo" };
    }
    const size = scaledSize(decoded.width, decoded.height);
    const canvas = document.createElement("canvas");
    canvas.width = size.width;
    canvas.height = size.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return fallback();
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, size.width, size.height);
    ctx.drawImage(decoded.source, 0, 0, size.width, size.height);
    // Free the full-resolution decode straight away (12–50 MP camera shots use a lot of phone memory).
    decoded.release();
    let blob = await canvasBlob(canvas, PHOTO_JPEG_QUALITY);
    if (blob && blob.size > MAX_UPLOAD_BYTES) blob = await canvasBlob(canvas, 0.7);
    canvas.width = 0;
    canvas.height = 0;
    if (!blob || blob.size === 0) return fallback();
    if (blob.size > MAX_UPLOAD_BYTES) throw new Error("That photo is still too big after resizing. Please choose a smaller one.");
    return { blob, name: jpegName(file.name) };
  } catch (e) {
    if (e instanceof Error && /still too big|over 5 MB|could not be opened|HEIC/.test(e.message)) throw e;
    return fallback();
  } finally {
    decoded.release();
  }
}
