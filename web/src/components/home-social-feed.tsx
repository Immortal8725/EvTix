"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api, getToken, SESSION_EVENT, when } from "@/lib/api";
import { KIND_LABEL, type ProfileKind, type WallPost, profilePath } from "@/lib/profiles";

type Recap = {
  id: string;
  caption: string | null;
  createdAt: string;
  eventSlug: string;
  eventTitle: string;
  city: string | null;
  photoUrl: string;
};
type Update = WallPost & { profile: { kind: ProfileKind; slug: string; name: string } };
type Photos = { posts: Recap[] };
type Updates = { posts?: Update[] };
const PHOTO_PATH = /^\/api\/v1\/events\/[a-f0-9-]{36}\/community-photos\/[a-f0-9-]{36}\/image$/i;

export function HomeSocialFeed() {
  const [photos, setPhotos] = useState<Recap[]>();
  const [photoError, setPhotoError] = useState(false);
  const [following, setFollowing] = useState<{ token: string; posts: Update[] | null; error?: boolean } | null>(null);
  const [tab, setTab] = useState<"community" | "following">("community");
  const [session, setSession] = useState(0);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    function refresh() {
      setFollowing(null);
      setSession((n) => n + 1);
    }
    window.addEventListener(SESSION_EVENT, refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener(SESSION_EVENT, refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setPhotoError(false);
    fetch("/api/v1/events/community-photo-feed", { cache: "no-store", credentials: "omit", signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error("Event photos unavailable");
        return response.json() as Promise<Photos>;
      })
      .then((data) => {
        if (!Array.isArray(data.posts)) throw new Error("Invalid photo feed");
        if (!controller.signal.aborted) setPhotos(data.posts.filter((p) => PHOTO_PATH.test(p.photoUrl)).slice(0, 12));
      })
      .catch(() => { if (!controller.signal.aborted) setPhotoError(true); });
    return () => controller.abort();
  }, [retry]);

  useEffect(() => {
    if (tab !== "following") return;
    const token = getToken();
    if (!token) return;
    const controller = new AbortController();
    setFollowing({ token, posts: null });
    api<Updates>("/api/v1/following", { cache: "no-store", signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted && getToken() === token) {
          setFollowing({ token, posts: (data.posts ?? []).filter((p) => p.event?.slug).slice(0, 12) });
        }
      })
      .catch(() => {
        if (!controller.signal.aborted && getToken() === token) setFollowing({ token, posts: null, error: true });
      });
    return () => controller.abort();
  }, [tab, session, retry]);

  // Do not render entries from a previous sign-in, even before its request is cancelled.
  const signedIn = typeof window !== "undefined" && !!getToken();
  const ownFeed = signedIn && following?.token === getToken() ? following : null;
  const toggleClass = "min-h-11 rounded-full border border-line px-4 text-sm font-semibold aria-pressed:border-gold aria-pressed:text-gold";

  return (
    <section id="social-feed" aria-labelledby="social-feed-title" className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="social-feed-title" className="font-display text-3xl">Azantix Feed</h2>
          <p className="text-sm text-muted">Public event recaps and updates from the people you follow.</p>
        </div>
        <a className="text-sm font-semibold text-gold underline" href="#event-search">Find events</a>
      </div>
      <div className="flex flex-wrap gap-2" aria-label="Feed views">
        <button type="button" aria-pressed={tab === "community"} onClick={() => setTab("community")} className={toggleClass}>Community</button>
        <button type="button" aria-pressed={tab === "following"} onClick={() => setTab("following")} className={toggleClass}>Following</button>
      </div>
      {tab === "community" && (
        photoError
        ? <p role="status" className="text-sm text-muted">Couldn’t load event photos. <button className="underline" onClick={() => setRetry((n) => n + 1)}>Try again</button></p>
        : photos === undefined
        ? <p role="status" className="text-sm text-muted">Loading event photos…</p>
        : photos.length === 0
        ? <p className="text-sm text-muted">No public event photos yet. Approved photos will appear here.</p>
        : <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {photos.map((p) =>
              <li key={p.id} className="overflow-hidden rounded-2xl border border-line bg-card">
                {/* This endpoint only lists public images. The image route rechecks visibility
                    and moderation, so old links stop working if access changes. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.photoUrl} alt={p.caption || `Photo from ${p.eventTitle}`} loading="lazy" decoding="async" className="aspect-[4/3] w-full bg-input object-cover" />
                <div className="space-y-2 p-4">
                  <p className="text-xs text-muted">{[p.city, p.createdAt && when(p.createdAt)].filter(Boolean).join(" · ")}</p>
                  <Link href={`/events/${encodeURIComponent(p.eventSlug)}`} className="block font-semibold hover:underline">{p.eventTitle}</Link>
                  {p.caption && <p className="whitespace-pre-wrap break-words text-sm">{p.caption}</p>}
                  <Link href={`/events/${encodeURIComponent(p.eventSlug)}`} className="inline-flex min-h-11 items-center text-sm font-semibold text-gold underline">View event</Link>
                </div>
              </li>
            )}
          </ul>
      )}
      {tab === "following" && (
        !signedIn
        ? <p className="text-sm text-muted"><Link className="text-gold underline" href="/login?next=%2F%23social-feed">Sign in</Link> to see updates from artists, venues and organisers you follow.</p>
        : ownFeed?.error
        ? <p role="status" className="text-sm text-muted">Couldn’t load updates. <button className="underline" onClick={() => setRetry((n) => n + 1)}>Try again</button></p>
        : !ownFeed?.posts
        ? <p role="status" className="text-sm text-muted">Loading updates…</p>
        : ownFeed.posts.length === 0
        ? <p className="text-sm text-muted">No event updates from your follows yet. <Link className="text-gold underline" href="/following">Go to Following</Link></p>
        : <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {ownFeed.posts.map((p) => p.event && <li key={p.id} className="space-y-2 rounded-2xl border border-line bg-card p-4">
              <Link href={profilePath(p.profile.kind, p.profile.slug)} className="font-semibold hover:underline">{p.profile.name}</Link>
              <p className="text-xs text-muted">{KIND_LABEL[p.profile.kind]}{p.createdAt ? ` · ${when(p.createdAt)}` : ""}</p>
              {p.caption && <p className="whitespace-pre-wrap break-words text-sm">{p.caption}</p>}
              <Link href={`/events/${encodeURIComponent(p.event.slug)}`} className="inline-flex min-h-11 items-center text-sm font-semibold text-gold underline">{p.event.title}</Link>
            </li>)}
          </ul>
      )}
    </section>
  );
}
