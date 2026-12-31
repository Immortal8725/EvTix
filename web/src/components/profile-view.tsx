"use client";

import { InfiniteList } from "@/components/infinite-list";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api, getToken, when } from "@/lib/api";
import { whatsAppHref } from "@/lib/share";
import { Badge } from "@/components/ui";
import { FollowButton } from "@/components/follow-button";
import { RatingBadge } from "@/components/ratings-reviews";
import { VerifiedBadge } from "@/components/verified-badge";
import { ProfileWall } from "@/components/profile-wall";
import { KIND_LABEL, Profile, profilePath, shareText } from "@/lib/profiles";

const SOCIAL_LABEL: Record<string, string> = {
  instagram: "Instagram", tiktok: "TikTok", x: "X", facebook: "Facebook", youtube: "YouTube",
  spotify: "Spotify", soundcloud: "SoundCloud", website: "Website",
};

/** The public page is rendered on the server for search; signed-in viewers get their follow state on top. */
export function ProfileView({ initial, pageUrl }: { initial: Profile; pageUrl: string }) {
  const [p, setP] = useState(initial);
  useEffect(() => {
    if (!getToken()) return;
    api<Profile>(`/api/v1/profiles/${initial.kind}/${encodeURIComponent(initial.slug)}`).then(setP).catch(() => {});
  }, [initial.kind, initial.slug]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-5">
        {p.photoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={p.photoUrl} alt="" className="h-24 w-24 rounded-full border border-line object-cover" />
        ) : (
          <div className="grid h-24 w-24 place-items-center rounded-full border border-line bg-card font-display text-4xl text-gold" aria-hidden>
            {p.name.slice(0, 1)}
          </div>
        )}
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-gold">
            {KIND_LABEL[p.kind]}
            {p.city ? ` · ${p.city}` : ""}
          </p>
          <h1 className="font-display text-4xl sm:text-5xl">
            {p.name}{" "}
            {p.kind === "organiser" && <VerifiedBadge verified={p.verified} label="Verified organiser" className="text-sm" />}
            {p.kind === "artist" && p.verified && (
              <span title="Verified by Azantix" aria-label="Verified" className="align-middle text-base">
                <Badge tone="moss">Verified</Badge>
              </span>
            )}
          </h1>
          {p.genres.length > 0 && <p className="mt-1 text-sm text-muted">{p.genres.join(" · ")}</p>}
          {p.kind === "organiser" && (p.organiserRatingCount ?? 0) > 0 && (
            <p className="mt-1.5 flex">
              <RatingBadge average={p.organiserAverageRating} count={p.organiserRatingCount} label="Organiser rating" />
            </p>
          )}
        </div>
      </div>
      <FollowButton
        key={String(p.following)}
        kind={p.kind}
        id={p.id}
        name={p.name}
        count={p.followerCount}
        following={p.following}
        returnPath={profilePath(p.kind, p.slug)}
      />
      {p.bio && <p className="max-w-2xl whitespace-pre-wrap text-paper/80">{p.bio}</p>}
      <div className="flex flex-wrap gap-3 text-sm">
        {Object.entries(p.socials).map(([k, v]) => (
          <a key={k} href={v} target="_blank" rel="noopener nofollow" className="text-gold underline">
            {SOCIAL_LABEL[k] ?? k}
          </a>
        ))}
        <a href={whatsAppHref(shareText(p, pageUrl))} target="_blank" rel="noopener" className="underline">
          Share on WhatsApp
        </a>
        {p.kind === "artist" && !p.verified && (
          <Link href={`/claim/artist/${p.id}?name=${encodeURIComponent(p.name)}`} className="text-muted underline">
            Is this you? Claim this page
          </Link>
        )}
      </div>

      <section aria-labelledby="up-h">
        <h2 id="up-h" className="font-display text-2xl">Upcoming events</h2>
        {p.events.length === 0 ? (
          <p className="mt-2 text-sm text-muted">Nothing on sale right now. Follow to hear first.</p>
        ) : (
          <ul className="mt-3 grid gap-3 sm:grid-cols-2">
            <InfiniteList as="li">
              {p.events.map((e) => (
              <li key={e.id}>
                <Link href={`/events/${e.slug}`} className="block rounded-2xl border border-line bg-card p-4 hover:border-gold">
                  <span className="text-sm text-gold">{when(e.startDateTime)}</span>
                  <span className="block font-semibold">{e.title}</span>
                  <span className="text-sm text-muted">{[e.venueName, e.city].filter(Boolean).join(" · ")}</span>
                </Link>
              </li>
            ))}
            </InfiniteList>
          </ul>
        )}
      </section>

      <ProfileWall kind={p.kind} id={p.id} name={p.name} posts={p.wall} canPost={p.canPost} events={p.events} pageUrl={pageUrl} />
    </div>
  );
}
