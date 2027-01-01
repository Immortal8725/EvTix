"use client";

import { useSyncExternalStore } from "react";
import {
  discardBackgroundVideoPost,
  getPendingVideoPosts,
  getPendingVideoPostsServer,
  retryBackgroundVideoPost,
  subscribePendingVideoPosts,
} from "@/lib/background-video-post";

function usePending() {
  return useSyncExternalStore(subscribePendingVideoPosts, getPendingVideoPosts, getPendingVideoPostsServer);
}

/** Small status pill under the header while a video post uploads in the background. */
export function VideoUploadPill() {
  const jobs = usePending();
  if (jobs.length === 0) return null;
  const job = jobs[0];
  const pct = Math.round(job.progress * 100);
  const label = job.status === "failed" ? "Video post failed" : job.status === "publishing" ? "Publishing video…" : "Uploading video… " + pct + "%";
  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="video-upload-pill"
      className="fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+5rem)] z-50 mx-auto max-w-md rounded-2xl border border-line bg-card/95 px-3 py-2 text-sm text-paper shadow-lg backdrop-blur"
    >
      <div className="flex items-center gap-3">
        {job.poster ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={job.poster} alt="" className="size-9 rounded-lg object-cover" />
        ) : null}
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{label}{jobs.length > 1 ? " (" + jobs.length + " videos)" : ""}</p>
          {job.status === "failed" ? <p className="truncate text-xs text-red-400">{job.error}</p> : null}
          {job.status !== "failed" ? (
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/15" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label="Video upload progress">
              <div className="h-full rounded-full bg-action transition-[width]" style={{ width: pct + "%" }} />
            </div>
          ) : null}
        </div>
        {job.status === "failed" ? (
          <>
            <button type="button" onClick={() => retryBackgroundVideoPost(job.id)} className="min-h-9 rounded-full bg-action px-3 text-xs font-semibold text-action-fg">Retry</button>
            <button type="button" onClick={() => discardBackgroundVideoPost(job.id)} className="min-h-9 rounded-full border border-line px-3 text-xs font-semibold">Discard</button>
          </>
        ) : null}
      </div>
    </div>
  );
}

/** The author's own pending video posts, shown at the top of the feed with a Processing state. */
export function PendingVideoPosts() {
  const jobs = usePending();
  if (jobs.length === 0) return null;
  return (
    <div className="space-y-3" data-testid="pending-video-posts">
      {jobs.map((job) => {
        const pct = Math.round(job.progress * 100);
        return (
          <article key={job.id} className="rounded-2xl border border-line bg-card p-3 text-paper">
            <div className="mb-2 flex items-center justify-between gap-2">
              <p className="truncate text-sm font-semibold">{job.authorName || "You"}</p>
              <span className="rounded-full bg-action/15 px-2 py-0.5 text-xs font-semibold text-[var(--gold-text)]" data-testid="pending-video-status">
                {job.status === "failed" ? "Not posted" : job.status === "publishing" ? "Publishing…" : "Processing… " + pct + "%"}
              </span>
            </div>
            {job.caption ? <p className="mb-2 whitespace-pre-wrap text-sm">{job.caption}</p> : null}
            <video src={job.previewUrl} poster={job.poster || undefined} muted playsInline preload="metadata" className="block max-h-[520px] w-full rounded-xl bg-black object-contain" />
            {job.status !== "failed" ? (
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/15">
                <div className="h-full rounded-full bg-action transition-[width]" style={{ width: pct + "%" }} />
              </div>
            ) : (
              <div className="mt-2 flex items-center gap-2">
                <p className="flex-1 text-xs text-red-400">{job.error}</p>
                <button type="button" onClick={() => retryBackgroundVideoPost(job.id)} className="min-h-9 rounded-full bg-action px-3 text-xs font-semibold text-action-fg">Retry</button>
                <button type="button" onClick={() => discardBackgroundVideoPost(job.id)} className="min-h-9 rounded-full border border-line px-3 text-xs font-semibold">Discard</button>
              </div>
            )}
          </article>
        );
      })}
    </div>
  );
}
