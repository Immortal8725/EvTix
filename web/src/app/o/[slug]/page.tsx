"use client";

import { InfiniteList } from "@/components/infinite-list";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { api, getToken, when } from "@/lib/api";
import { FollowOrganiser } from "@/components/follow-organiser";
import { EventReviews } from "@/components/event-reviews";
import { RatingBadge } from "@/components/ratings-reviews";

type Profile = {
  id: string;
  slug: string;
  businessName: string;
  followerCount: number;
  following?: boolean;
  events: { id: string; slug: string; title: string; city: string; startDateTime: string }[];
  organiserAverageRating?: number | null;
  organiserRatingCount?: number | null;
};

export default function OrganiserPage() {
  const { slug } = useParams<{ slug: string }>();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api<Profile>(`/api/v1/o/${slug}`).then(setProfile).catch((e) => setError(e.message));
  }, [slug]);

  if (error) return <p className="text-danger">{error}</p>;
  if (!profile) return <p>Opening organiser…</p>;

  return (
    <div className="space-y-6">
      <p className="text-xs uppercase tracking-[0.2em] text-gold">Organiser</p>
      <h1 className="font-display text-5xl">{profile.businessName}</h1>
      {(profile.organiserRatingCount ?? 0) > 0 && (
        <RatingBadge average={profile.organiserAverageRating} count={profile.organiserRatingCount} label="Organiser rating" />
      )}
      <FollowOrganiser
        organizerId={profile.id}
        slug={profile.slug}
        name={profile.businessName}
        count={profile.followerCount}
        following={profile.following}
        returnPath={`/o/${profile.slug}`}
      />
      <p className="text-sm text-muted">
        New events show up in the app. WhatsApp only if you opted in. {getToken() ? "" : "Sign in to follow."}
      </p>
      <div className="grid gap-3">
        <InfiniteList>
          {profile.events.map((event) => (
          <Link key={event.id} href={`/events/${event.slug}`} className="card block p-4">
            <p className="text-xs text-gold">{when(event.startDateTime)} · {event.city}</p>
            <p className="font-display text-2xl">{event.title}</p>
          </Link>
        ))}
        </InfiniteList>
      </div>
      <EventReviews organiserSlug={profile.slug} />
    </div>
  );
}
