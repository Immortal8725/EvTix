"use client";

import { Banner } from "@/components/banner";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api, getToken, when } from "@/lib/api";
import { KIND_LABEL, ProfileEvent, ProfileKind, profilePath } from "@/lib/profiles";

type Following = {
  profiles: { kind: ProfileKind; id: string; name: string; slug: string; photoUrl?: string | null }[];
  events: ProfileEvent[];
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
      <h1 className="font-display text-4xl">Following</h1>
      <section>
        <h2 className="font-display text-2xl">Coming up from who you follow</h2>
        {data.events.length === 0 ? (
          <p className="mt-2 text-sm text-muted">Nothing announced yet. We&apos;ll tell you the moment something is.</p>
        ) : (
          <ul className="mt-3 grid gap-3 sm:grid-cols-2">
            {data.events.map((e) => (
              <li key={e.id}>
                <Link href={`/events/${e.slug}`} className="flex items-center gap-3 rounded-2xl border border-line bg-card p-3 hover:border-gold">
                  <span className="block h-16 w-16 shrink-0 overflow-hidden rounded-xl">
                    <Banner src={e.bannerImageUrl} title={e.title} className="h-16" size="thumb" />
                  </span>
                  <span className="min-w-0">
                    <span className="text-sm text-gold">{when(e.startDateTime)}</span>
                    <span className="block font-semibold">{e.title}</span>
                    <span className="text-sm text-muted">{[e.venueName, e.city].filter(Boolean).join(" · ")}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section>
        <h2 className="font-display text-2xl">Artists, organisers and venues</h2>
        {data.profiles.length === 0 ? (
          <p className="mt-2 text-sm text-muted">You&apos;re not following anyone yet. Tap Follow on an event, artist or venue page.</p>
        ) : (
          <ul className="mt-3 divide-y divide-line rounded-2xl border border-line">
            {data.profiles.map((p) => (
              <li key={p.kind + p.id}>
                <Link href={profilePath(p.kind, p.slug)} className="flex items-center justify-between p-4 hover:bg-card">
                  <span className="font-semibold">{p.name}</span>
                  <span className="text-xs uppercase tracking-wider text-muted">{KIND_LABEL[p.kind]}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
