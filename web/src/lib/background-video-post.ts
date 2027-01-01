import { emitPostCreated } from "@/lib/profile-grid";
import { createSocialPost, type SocialPost } from "@/lib/shops";
import { uploadPostVideoShared } from "@/lib/video-upload";

/**
 * Background video posts. When the author taps Post while the video is still uploading, the composer
 * closes and the upload carries on here, outside React, so it survives in-app navigation.
 * The feed shows the pending post with its local preview and progress; it is published once the upload
 * finishes. A failed upload or publish stays visible with Retry, so the post is never silently lost.
 */
export type PendingVideoPost = {
  id: string;
  status: "uploading" | "publishing" | "failed";
  progress: number;
  error: string;
  previewUrl: string;
  poster: string | null;
  caption: string;
  authorName: string;
  authorAvatarUrl: string | null;
  createdAt: number;
};

type Job = PendingVideoPost & {
  file: File;
  durationSeconds: number | null;
  uploaded: { url: string; durationSec?: number } | null;
  payload: Parameters<typeof createSocialPost>[0];
};

const jobs = new Map<string, Job>();
const listeners = new Set<() => void>();
let snapshot: PendingVideoPost[] = [];

function publishSnapshot() {
  snapshot = [...jobs.values()].map(({ id, status, progress, error, previewUrl, poster, caption, authorName, authorAvatarUrl, createdAt }) => ({
    id, status, progress, error, previewUrl, poster, caption, authorName, authorAvatarUrl, createdAt,
  }));
  listeners.forEach((l) => l());
  syncUnloadGuard();
}

export function subscribePendingVideoPosts(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getPendingVideoPosts(): PendingVideoPost[] {
  return snapshot;
}


let unloadGuard = false;
function syncUnloadGuard() {
  if (typeof window === "undefined") return;
  const busy = [...jobs.values()].some((j) => j.status !== "failed");
  if (busy && !unloadGuard) {
    window.addEventListener("beforeunload", warnBeforeUnload);
    unloadGuard = true;
  } else if (!busy && unloadGuard) {
    window.removeEventListener("beforeunload", warnBeforeUnload);
    unloadGuard = false;
  }
}
function warnBeforeUnload(e: BeforeUnloadEvent) {
  e.preventDefault();
  e.returnValue = "";
}

const EMPTY: PendingVideoPost[] = [];
export function getPendingVideoPostsServer(): PendingVideoPost[] {
  return EMPTY;
}

async function run(job: Job) {
  try {
    if (!job.uploaded) {
      job.status = "uploading";
      job.error = "";
      publishSnapshot();
      job.uploaded = await uploadPostVideoShared(job.file, job.durationSeconds, (f) => {
        job.progress = f;
        publishSnapshot();
      });
    }
    job.status = "publishing";
    job.progress = 1;
    publishSnapshot();
    const created: SocialPost = await createSocialPost({
      ...job.payload,
      videoUrl: job.uploaded.url,
      videoDurationSec: job.uploaded.durationSec ?? job.durationSeconds,
    });
    jobs.delete(job.id);
    publishSnapshot();
    URL.revokeObjectURL(job.previewUrl);
    emitPostCreated(created);
  } catch (err) {
    job.status = "failed";
    const raw = err instanceof Error ? err.message : "";
    job.error = !raw || /failed to fetch|networkerror|load failed|network/i.test(raw)
      ? "The upload lost connection. Tap Retry to try again."
      : raw;
    publishSnapshot();
  }
}

export function startBackgroundVideoPost(input: {
  file: File;
  durationSeconds: number | null;
  previewUrl: string;
  poster: string | null;
  caption: string;
  authorName: string;
  authorAvatarUrl: string | null;
  payload: Parameters<typeof createSocialPost>[0];
}): string {
  const id = "pending-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 7);
  const job: Job = {
    id,
    status: "uploading",
    progress: 0,
    error: "",
    previewUrl: input.previewUrl,
    poster: input.poster,
    caption: input.caption,
    authorName: input.authorName,
    authorAvatarUrl: input.authorAvatarUrl,
    createdAt: Date.now(),
    file: input.file,
    durationSeconds: input.durationSeconds,
    uploaded: null,
    payload: input.payload,
  };
  jobs.set(id, job);
  publishSnapshot();
  void run(job);
  return id;
}

export function retryBackgroundVideoPost(id: string) {
  const job = jobs.get(id);
  if (!job || job.status !== "failed") return;
  void run(job);
}

export function discardBackgroundVideoPost(id: string) {
  const job = jobs.get(id);
  if (!job) return;
  jobs.delete(id);
  URL.revokeObjectURL(job.previewUrl);
  publishSnapshot();
}
