import { api, uploadWithProgress } from "@/lib/api";
import { VIDEO_UPLOAD_PATH } from "@/lib/event-engagement";

export type VideoUploadResult = { url: string; durationSec?: number };

type SignResponse = {
  direct: boolean;
  bucket?: string;
  path?: string;
  token?: string;
  resumableEndpoint?: string;
  signedUrl?: string;
  publicUrl?: string;
  chunkSize?: number;
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function b64(s: string): string {
  return btoa(String.fromCharCode(...new TextEncoder().encode(s)));
}

function xhrSend(method: string, url: string, headers: Record<string, string>, body: Blob | null, onBytes?: (loaded: number) => void): Promise<{ status: number; headers: Record<string, string>; text: string }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(method, url);
    for (const [k, v] of Object.entries(headers)) xhr.setRequestHeader(k, v);
    if (onBytes) xhr.upload.onprogress = (e) => onBytes(e.loaded);
    xhr.onload = () => {
      const headers: Record<string, string> = {};
      for (const line of xhr.getAllResponseHeaders().trim().split(/[\r\n]+/)) {
        const i = line.indexOf(":");
        if (i > 0) headers[line.slice(0, i).trim().toLowerCase()] = line.slice(i + 1).trim();
      }
      resolve({ status: xhr.status, headers, text: xhr.responseText || "" });
    };
    xhr.onerror = () => reject(new Error("network"));
    xhr.ontimeout = () => reject(new Error("network"));
    xhr.timeout = 180000;
    xhr.send(body);
  });
}

/**
 * Uploads a post video straight to Supabase Storage with a signed upload URL, so the bytes never pass
 * through the web host. Retries automatically when the connection drops.
 * Falls back to the multipart upload through the API when direct uploads are not configured.
 */
type Shared = { promise: Promise<VideoUploadResult>; progress: number; listeners: Set<(f: number) => void> };
const shared = new WeakMap<File, Shared>();

/**
 * Same as uploadPostVideo, but a file that is already uploading (the composer starts the upload as soon
 * as the video is picked) reuses that upload instead of sending the bytes a second time.
 */
export function uploadPostVideoShared(file: File, durationSeconds: number | null, onProgress: (fraction: number) => void): Promise<VideoUploadResult> {
  const existing = shared.get(file);
  if (existing) {
    existing.listeners.add(onProgress);
    onProgress(existing.progress);
    return existing.promise.finally(() => existing.listeners.delete(onProgress));
  }
  const entry: Shared = { promise: null as unknown as Promise<VideoUploadResult>, progress: 0, listeners: new Set([onProgress]) };
  entry.promise = uploadPostVideo(file, durationSeconds, (f) => {
    entry.progress = f;
    entry.listeners.forEach((l) => l(f));
  });
  shared.set(file, entry);
  // A failed upload is not reused, so Retry starts a fresh attempt.
  entry.promise.catch(() => shared.delete(file));
  return entry.promise;
}

export async function uploadPostVideo(file: File, durationSeconds: number | null, onProgress: (fraction: number) => void): Promise<VideoUploadResult> {
  let sign: SignResponse | null = null;
  try {
    sign = await api<SignResponse>("/api/v1/uploads/video/sign", {
      method: "POST",
      body: JSON.stringify({ fileName: file.name, contentType: file.type, size: file.size, durationSeconds }),
    });
  } catch (err) {
    // Older API without direct uploads.
    if (!(err instanceof Error) || !/404|not found/i.test(err.message)) throw err;
  }
  if (!sign || !sign.direct || !sign.path) {
    const path = VIDEO_UPLOAD_PATH + (durationSeconds ? "?durationSeconds=" + durationSeconds : "");
    const r = await uploadWithProgress<VideoUploadResult>(path, file, file.name || "video.mp4", onProgress);
    if (!r?.url) throw new Error("The video uploaded but no link came back. Please try again.");
    return r;
  }

  if (!sign.signedUrl) throw new Error("Could not start the video upload. Please try again.");
  // One PUT straight to the signed Storage URL (it carries its own token). Retries the whole file with
  // backoff when the connection drops; Storage replaces the object on retry (upsert).
  let failures = 0;
  const maxFailures = 5;
  for (;;) {
    try {
      const r = await xhrSend("PUT", sign.signedUrl, { "Content-Type": file.type || "application/octet-stream", "x-upsert": "true" }, file, (loaded) => onProgress(Math.min(0.99, loaded / file.size)));
      if (r.status >= 200 && r.status < 300) break;
      if (r.status === 413) throw new Error("That video is too big. Max 50 MB / 90 seconds.");
      if (r.status >= 400 && r.status < 500 && r.status !== 408 && r.status !== 429) throw new Error("The video upload was refused (" + r.status + "). Please try again.");
      throw new Error("network");
    } catch (err) {
      if (err instanceof Error && /too big|refused/.test(err.message)) throw err;
      if (++failures >= maxFailures) throw new Error("The upload lost connection. Tap Retry to try again.");
      onProgress(0);
      await sleep(Math.min(8000, 500 * 2 ** failures));
    }
  }
  onProgress(1);
  const done = await api<VideoUploadResult>("/api/v1/uploads/video/complete", {
    method: "POST",
    body: JSON.stringify({ path: sign.path, durationSeconds }),
  });
  if (!done?.url) throw new Error("The video uploaded but no link came back. Please try again.");
  return done;
}
