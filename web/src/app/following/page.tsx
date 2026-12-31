"use client";

import { InfiniteList } from "@/components/infinite-list";
import { EventLikeButton } from "@/components/event-like-button";
import { Banner } from "@/components/banner";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api, getToken, when } from "@/lib/api";
import { KIND_LABEL, ProfileEvent, ProfileKind, profilePath, WallPost } from "@/lib/profiles";

type Following = {
  profiles: { kind: ProfileKind; id: string; name: string; slug: string; photoUrl?: string | null }[];
  events: ProfileEvent[];
  posts?: (WallPost & { profile: { kind: ProfileKind; name: string; slug: string } })[];
};

export default function FollowingPage() {
  const [data, setData] = useState<Following | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    if (!getToken()) return setErr("login");
    api<Following>("/api/v1/following").then(setData).catch((e) => setErr(e.message));
  }, []);

  if (err === "login")
    return (
      <p>
        <Link href="/login?next=/following" className="text-gold underline">Sign in</Link> to see who you follow.
      </p>
    );
  if (err) return <p className="text-danger">{err}</p>;
  if (!data) return <p>Opening your follows…</p>;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-4xl">Following</h1>
        <Link href="/artist/start" className="rounded-full border border-line px-4 py-2 text-sm font-semibold hover:bg-input">Create an artist profile</Link>
      </div>
      <section aria-labelledby="following-updates">
        <h2 id="following-updates" className="font-display text-2xl">Latest posts</h2>
        {(data.posts?.length ?? 0) > 0 ? (
          <ul className="mt-3 grid gap-3 sm:grid-cols-2">
            <InfiniteList as="li">
              {data.posts?.map((post) => (
              <li key={post.id} className="space-y-2 rounded-2xl border border-line bg-card p-4 text-sm">
                <Link className="font-semibold hover:underline" href={profilePath(post.profile.kind, post.profile.slug)}>
                  {post.profile.name}
                </Link>
                <p className="text-xs text-muted">{KIND_LABEL[post.profile.kind]}{post.createdAt ? ` · ${when(post.createdAt)}` : ""}</p>
                {post.caption && <p className="whitespace-pre-wrap break-words">{post.caption}</p>}
                <div className="flex flex-wrap gap-3">
                  {post.event && <Link className="text-gold underline" href={`/events/${encodeURIComponent(post.event.slug)}`}>{post.event.title}</Link>}
                  {post.source !== "update" && <Link className="text-gold underline" href={`${profilePath(post.profile.kind, post.profile.slug)}#wall-h`}>Watch on profile</Link>}
                </div>
              </li>
            ))}
            </InfiniteList>
          </ul>
        ) : (
          <p className="mt-2 text-sm text-muted">No posts from your follows yet.</p>
        )}
      </section>
      <section>
        <h2 className="font-display text-2xl">Coming up from who you follow</h2>
        {data.events.length === 0 ? (
          <p className="mt-2 text-sm text-muted">Nothing announced yet. We&apos;ll tell you the moment something is.</p>
        ) : (
          <ul className="mt-3 grid gap-3 sm:grid-cols-2">
            <InfiniteList as="li">
              {data.events.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-line bg-card p-3">
                <Link href={`/events/${e.slug}`} className="flex min-w-0 flex-1 items-center gap-3 rounded-xl hover:underline">
                  <span className="block h-16 w-16 shrink-0 overflow-hidden rounded-xl">
                    <Banner src={e.bannerImageUrl} title={e.title} className="h-16" size="thumb" />
                  </span>
                  <span className="min-w-0">
                    <span className="text-sm text-gold">{when(e.startDateTime)}</span>
                    <span className="block font-semibold">{e.title}</span>
                    <span className="text-sm text-muted">{[e.venueName, e.city].filter(Boolean).join(" · ")}</span>
                  </span>
                </Link>
                <EventLikeButton eventId={e.id} />
              </li>
            ))}
            </InfiniteList>
          </ul>
        )}
      </section>
      <section>
        <h2 className="font-display text-2xl">Artists, organisers and venues</h2>
        {data.profiles.length === 0 ? (
          <p className="mt-2 text-sm text-muted">You&apos;re not following anyone yet. Tap Follow on an event, artist or venue page.</p>
        ) : (
          <ul className="mt-3 divide-y divide-line rounded-2xl border border-line">
            <InfiniteList as="li">
              {data.profiles.map((p) => (
              <li key={p.kind + p.id}>
                <Link href={profilePath(p.kind, p.slug)} className="flex items-center justify-between p-4 hover:bg-card">
                  <span className="font-semibold">{p.name}</span>
                  <span className="text-xs uppercase tracking-wider text-muted">{KIND_LABEL[p.kind]}</span>
                </Link>
              </li>
            ))}
            </InfiniteList>
          </ul>
        )}
      </section>
    </div>
  );
}
