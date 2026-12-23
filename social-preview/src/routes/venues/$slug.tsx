import { createFileRoute, Link } from "@tanstack/react-router";
import { Shell } from "@/components/azantix/shell";
import { ProfileHeader, Stars } from "@/components/azantix/pieces";
import { ReviewBox } from "@/components/azantix/review-box";
import { DemandReport } from "@/components/azantix/demand-report";
import { eventsForVenue, seedReviews, venueBy } from "@/lib/azantix/data";
import { frequencyFor } from "@/lib/azantix/demand";
import { zar } from "@/lib/azantix/money";
import { EMPTY_CLAIMS, PROFILE_PHOTO, sessionPerson, useAz } from "@/lib/azantix/store";

export const Route = createFileRoute("/venues/$slug")({ component: VenuePage });

function VenuePage() {
  const { slug } = Route.useParams();
  const claims = useAz((s) => s.profileClaims ?? EMPTY_CLAIMS);
  const claim = claims.find((item) => item.kind === "venue" && item.slug === slug && item.status !== "declined");
  const seed = venueBy(slug);
  const key = `venue:${slug}`;
  const following = useAz((s) => !!s.follows[key]);
  const toggle = useAz((s) => s.toggleFollow);
  const person = useAz(sessionPerson);
  const freq = frequencyFor(slug);

  if (!seed && !claim) {
    return (
      <Shell>
        <p className="px-4 py-8 text-muted">Venue not found.</p>
      </Shell>
    );
  }

  const name = claim?.name ?? seed!.name;
  const shows = seed ? eventsForVenue(seed.slug) : [];
  const reviews = seed ? (seedReviews[seed.slug] ?? []) : [];
  return (
    <Shell>
      <ProfileHeader
        kind="Venue"
        name={name}
        photo={seed?.photo ?? PROFILE_PHOTO.venue}
        cover={seed?.cover ?? PROFILE_PHOTO.venue}
        city={claim?.city ?? seed!.city}
        badge={claim ? (claim.status === "verified" ? "venue" : null) : seed!.verified ? "venue" : null}
        followers={(seed?.followers ?? 0) + (following ? 1 : 0)}
        following={following}
        onFollow={() => toggle(key)}
      />
      <div className="space-y-4 px-4 pb-8">
        {claim?.status === "pending" && <p className="text-sm text-muted">Not verified yet. The desk still has to check this venue.</p>}
        <p className="text-sm text-muted">{claim?.detail || seed?.address}</p>
        {seed && (
          <p>
            <Stars value={seed.rating} /> {seed.rating.toFixed(1)} · {seed.reviewCount} reviews
          </p>
        )}
        <p>{claim?.bio ?? seed!.bio}</p>
        <h2 className="font-display text-2xl">What’s on</h2>
        <ul className="space-y-3">
          {shows.map((event) => (
            <li key={event.slug}>
              <Link to="/events/$slug" params={{ slug: event.slug }} className="flex gap-3">
                <img src={event.image} alt="" className="size-20 rounded-xl object-cover" />
                <div>
                  <p className="font-semibold">{event.title}</p>
                  <p className="text-sm text-muted">{event.when}</p>
                  <p className="text-sm">{event.price === 0 ? "Free" : zar(event.price)}</p>
                </div>
              </Link>
            </li>
          ))}
          {shows.length === 0 && <li className="text-sm text-muted">No listings yet.</li>}
        </ul>
        <h2 className="font-display text-2xl">Reviews</h2>
        <ul className="space-y-2">
          {reviews.map((review) => (
            <li key={review.id} className="rounded-2xl border border-line p-3 text-sm">
              <Stars value={review.rating} /> <span className="font-semibold">{review.name}</span>
              <p className="mt-1">{review.text}</p>
            </li>
          ))}
        </ul>
        <ReviewBox target={`venue:${slug}`} />
        {person && (person.superAdmin || person.roles.includes("organizer")) && freq && (
          <DemandReport
            title="Regulars of this room"
            note="How often people come back. No person on the chart."
            kpis={[
              { label: "Repeat", value: `${Math.round(((freq.returning + freq.regulars) / (freq.once + freq.returning + freq.regulars)) * 100)}%` },
              { label: "Regulars", value: String(freq.regulars) },
            ]}
            bars={[
              { label: "Once", value: freq.once },
              { label: "2–3 times", value: freq.returning },
              { label: "4+ regulars", value: freq.regulars },
            ]}
            trend={freq.nightsTrend}
            trendLabel="Last 6 nights"
          />
        )}
      </div>
    </Shell>
  );
}
