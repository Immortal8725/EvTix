"use client";

import { InfiniteList } from "@/components/infinite-list";
import { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { api, getToken } from "@/lib/api";
import { whatsAppHref } from "@/lib/share";
import { Button, Input } from "@/components/ui";
import { checkUpload, ProfileEvent, ProfileKind, safeEmbed, WallPost } from "@/lib/profiles";

const REASONS = ["spam", "abuse", "nudity", "violence", "copyright", "scam", "other"];

/** One-way wall: the owner posts short videos. Fans watch, share and report. No comments, no likes. */
export function ProfileWall({
  kind,
  id,
  name,
  posts: initial,
  canPost,
  events,
  pageUrl,
}: {
  kind: ProfileKind;
  id: string;
  name: string;
  posts: WallPost[];
  canPost?: boolean;
  events: ProfileEvent[];
  pageUrl: string;
}) {
  const [posts, setPosts] = useState(initial);
  const [url, setUrl] = useState("");
  const [caption, setCaption] = useState("");
  const [update, setUpdate] = useState("");
  const [eventId, setEventId] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [poster, setPoster] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);

  async function addUpdate() {
    setBusy(true);
    try {
      const newPost = await api<WallPost>(`/api/v1/profiles/${kind}/${id}/wall/updates`, {
        method: "POST",
        body: JSON.stringify({ text: update, eventId: eventId || null }),
      });
      setPosts((previous) => [newPost, ...previous]);
      setUpdate("");
      toast.success("Update posted");
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function addLink() {
    setBusy(true);
    try {
      const p = await api<WallPost>(`/api/v1/profiles/${kind}/${id}/wall`, {
        method: "POST",
        body: JSON.stringify({ url, caption, eventId: eventId || null }),
      });
      setPosts([p, ...posts]);
      setUrl("");
      setCaption("");
      toast.success("Video added. Followers get one alert a day at most.");
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function seconds(f: File) {
    return new Promise<number | null>((resolve) => {
      const v = document.createElement("video");
      v.preload = "metadata";
      v.onloadedmetadata = () => resolve(Number.isFinite(v.duration) ? Math.ceil(v.duration) : null);
      v.onerror = () => resolve(null);
      v.src = URL.createObjectURL(f);
    });
  }

  async function addUpload() {
    if (!file || !poster) return toast.error("Choose a video and a poster image");
    const secs = await seconds(file);
    const problem = checkUpload(file, secs);
    if (problem) return toast.error(problem);
    setBusy(true);
    try {
      const form = new FormData();
      form.append("video", file);
      form.append("poster", poster);
      form.append("caption", caption);
      if (secs != null) form.append("durationSeconds", String(secs));
      if (eventId) form.append("eventId", eventId);
      const res = await fetch(`/api/v1/profiles/${kind}/${id}/wall/upload`, {
        method: "POST",
        body: form,
        headers: { Authorization: `Bearer ${getToken() ?? ""}` },
      });
      const p = (await res.json().catch(() => ({}))) as WallPost & { error?: string };
      if (!res.ok) throw new Error(p.error || `Upload failed (${res.status})`);
      setPosts([p, ...posts]);
      setFile(null);
      setPoster(null);
      setCaption("");
      toast.success("Video uploaded");
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function remove(post: WallPost) {
    if (!confirm("Delete this post?")) return;
    try {
      await api(`/api/v1/wall/${post.id}`, { method: "DELETE" });
      setPosts(posts.filter((p) => p.id !== post.id));
    } catch (err) {
      toast.error((err as Error).message);
    }
  }

  async function report(post: WallPost) {
    if (!getToken()) return toast.error("Sign in to report a post");
    const reason = prompt(`Why are you reporting this post? (${REASONS.join(", ")})`, "spam");
    if (!reason) return;
    try {
      await api(`/api/v1/wall/${post.id}/report`, { method: "POST", body: JSON.stringify({ reason: reason.trim().toLowerCase() }) });
      toast.success("Thanks. An Azantix admin will look at it.");
    } catch (err) {
      toast.error((err as Error).message);
    }
  }

  return (
    <section className="mt-10" aria-labelledby="wall-h">
      <h2 id="wall-h" className="font-display text-2xl">Posts</h2>
      <p className="text-sm text-muted">Posted by {name}. See their latest updates and videos.</p>
      {canPost && (
        <div className="mt-4 grid gap-2 rounded-2xl border border-line bg-card p-4 text-sm">
          <label className="grid gap-2">
            <strong>Post an update</strong>
            <textarea className="min-h-20 rounded-lg border border-line bg-input p-2" maxLength={280} value={update}
              onChange={(e) => setUpdate(e.target.value)} placeholder="Tell followers where you’ll be or what’s happening." />
          </label>
          {events.length > 0 && (
            <select className="rounded-lg border border-line bg-transparent px-2 py-2" value={eventId} onChange={(e) => setEventId(e.target.value)} aria-label="Link to an event">
              <option value="">Not linked to an event</option>
              {events.map((e) => (
                <option key={e.id} value={e.id}>{e.title}</option>
              ))}
            </select>
          )}
          <div className="flex flex-wrap gap-2">
            <Button onClick={addUpdate} disabled={busy || !update.trim()}>Post update</Button>
          </div>
          <details>
            <summary className="cursor-pointer text-muted">Add a video link</summary>
            <div className="mt-2 grid gap-2">
              <Input aria-label="Video link" placeholder="YouTube, TikTok or Instagram link" value={url} onChange={(e) => setUrl(e.target.value)} />
              <Input aria-label="Video caption" placeholder="Caption (optional, 280 characters)" maxLength={280} value={caption} onChange={(e) => setCaption(e.target.value)} />
              <Button onClick={addLink} disabled={busy || !url}>Add link</Button>
            </div>
          </details>
          <details>
            <summary className="cursor-pointer text-muted">Or upload a clip (MP4/WebM, 60 s, 50 MB)</summary>
            <div className="mt-2 grid gap-2">
              <label>Video <input type="file" accept="video/mp4,video/webm" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></label>
              <label>Poster image <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setPoster(e.target.files?.[0] ?? null)} /></label>
              <Button variant="ghost" onClick={addUpload} disabled={busy || !file || !poster}>Upload</Button>
              <span className="text-xs text-muted">Links are better: they cost nothing to stream. Uploads use our limited storage.</span>
            </div>
          </details>
        </div>
      )}
      {posts.length === 0 ? (
        <p className="mt-4 text-sm text-muted">No posts yet.</p>
      ) : (
        <ul className="mt-4 grid gap-6 sm:grid-cols-2">
          <InfiniteList as="li">
            {posts.map((p) => {
            const embed = safeEmbed(p.embedUrl);
            const share = p.watchUrl || pageUrl;
            return (
              <li key={p.id} className="overflow-hidden rounded-2xl border border-line bg-card">
                {(p.source !== "update" && (embed || p.videoUrl)) && <div className="aspect-[9/16] max-h-[560px] w-full bg-black">
                  {p.source === "upload" && p.videoUrl ? (
                    <video src={p.videoUrl} poster={p.posterUrl} controls playsInline preload="none" className="h-full w-full object-contain" />
                  ) : embed ? (
                    <iframe
                      src={embed}
                      title={p.caption || `${name} video`}
                      loading="lazy"
                      className="h-full w-full"
                      allow="encrypted-media; picture-in-picture; fullscreen"
                      referrerPolicy="strict-origin-when-cross-origin"
                      sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"
                    />
                  ) : null}
                </div>}
                <div className="grid gap-2 p-3 text-sm">
                  {p.caption && <p className="whitespace-pre-wrap break-words">{p.caption}</p>}
                  {p.event && (
                    <Link href={`/events/${p.event.slug}`} className="text-gold underline">Event: {p.event.title}</Link>
                  )}
                  <div className="flex flex-wrap gap-3 text-xs">
                    <a href={whatsAppHref(`${name} on Azantix\n${share}`)} target="_blank" rel="noopener" className="underline">Share on WhatsApp</a>
                    <button type="button" className="text-muted underline" onClick={() => report(p)}>Report</button>
                    {canPost && <button type="button" className="text-ember underline" onClick={() => remove(p)}>Delete</button>}
                  </div>
                </div>
              </li>
            );
          })}
          </InfiniteList>
        </ul>
      )}
    </section>
  );
}
