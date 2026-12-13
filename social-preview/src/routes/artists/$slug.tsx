import { createFileRoute, Link } from "@tanstack/react-router";
import { Shell } from "@/components/azantix/shell";
import { ProfileHeader } from "@/components/azantix/pieces";
import { DemandReport } from "@/components/azantix/demand-report";
import { artistBy, eventsForArtist, venueBy } from "@/lib/azantix/data";
import { zar } from "@/lib/azantix/money";
import { artistDemand } from "@/lib/azantix/demand";
import { EMPTY_CLAIMS, PROFILE_PHOTO, sessionPerson, useAz } from "@/lib/azantix/store";

export const Route = createFileRoute("/artists/$slug")({ component: ArtistPage });

function ArtistPage() {
  const { slug } = Route.useParams();
  const claims = useAz((s) => s.profileClaims ?? EMPTY_CLAIMS);
  const claim = claims.find((item) => item.kind === "artist" && item.slug === slug && item.status !== "declined");
  const seed = artistBy(slug);
  const key = `artist:${slug}`;
  const following = useAz((s) => !!s.follows[key]);
  const toggle = useAz((s) => s.toggleFollow);
  const person = useAz(sessionPerson);
  const crowd = artistDemand[slug];

  if (!seed && !claim) {
    return (
      <Shell>
        <p className="px-4 py-8 text-muted">Artist not found.</p>
      </Shell>
    );
  }

  const name = claim?.name ?? seed!.name;
  const shows = seed ? eventsForArtist(seed.slug) : [];
  return (
    <Shell>
      <ProfileHeader
        kind="Artist"
        name={name}
        photo={seed?.photo ?? PROFILE_PHOTO.artist}
        cover={shows[0]?.image}
        city={claim?.city ?? seed!.city}
        badge={claim ? (claim.status === "verified" ? "artist" : null) : seed!.verified ? "artist" : null}
        followers={(seed?.followers ?? 0) + (following ? 1 : 0)}
        following={following}
        onFollow={() => toggle(key)}
        genres={claim ? claim.detail.split(",").map((item) => item.trim()).filter(Boolean) : seed!.genres}
      />
      <div className="space-y-4 px-4 pb-8">
        {claim?.status === "pending" && <p className="text-sm text-muted">Not verified yet. The desk still has to check this artist.</p>}
        <p>{claim?.bio ?? seed!.bio}</p>
        <h2 className="font-display text-2xl">Events</h2>
        <ul className="space-y-3">
          {shows.map((event) => {
            const venue = venueBy(event.venueSlug);
            return (
              <li key={event.slug}>
                <Link to="/events/$slug" params={{ slug: event.slug }} className="flex gap-3">
                  <img src={event.image} alt="" className="size-20 rounded-xl object-cover" />
                  <div>
                    <p className="font-semibold">{event.title}</p>
                    <p className="text-sm text-muted">
                      {event.when} · {venue?.name}
                    </p>
                    <p className="text-sm">{event.price === 0 ? "Free" : zar(event.price)}</p>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
        {person && (person.superAdmin || person.roles.includes("organizer")) && crowd && (
          <DemandReport
            title="Where this crowd is"
            note="Cities and rooms that buy this artist. Counts only."
            kpis={[
              { label: "Come back", value: `${crowd.repeat}%` },
              { label: "Cities", value: String(crowd.cities.length) },
            ]}
            bars={[...crowd.cities, ...crowd.venues]}
          />
        )}
      </div>
    </Shell>
  );
}
