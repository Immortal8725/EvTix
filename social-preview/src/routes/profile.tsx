import { createFileRoute, Link } from "@tanstack/react-router";
import { Shell } from "@/components/azantix/shell";
import { VerifiedBadge } from "@/components/azantix/pieces";
import { artists, crew, eventBy, events, gigBy, venues } from "@/lib/azantix/data";
import { zar } from "@/lib/azantix/money";
import { ROLE_LABEL, sessionPerson, useAz, type BadgeKind } from "@/lib/azantix/store";

export const Route = createFileRoute("/profile")({ component: Profile });

function Profile() {
  const signedIn = useAz((s) => s.signedIn !== false);
  const activeRole = useAz((s) => s.activeRole ?? "buyer");
  const tickets = useAz((s) => s.tickets);
  const saved = useAz((s) => s.saved);
  const follows = useAz((s) => s.follows);
  const responses = useAz((s) => s.responses);
  const held = events.filter((e) => tickets[e.slug]);
  const mine = Object.entries(responses);
  const bookmarked = events.filter((e) => saved[e.slug]);
  const followedArtists = artists.filter((a) => follows[`artist:${a.slug}`]);
  const followedVenues = venues.filter((v) => follows[`venue:${v.slug}`]);
  const person = useAz(sessionPerson);
  const heldBadges: BadgeKind[] = person
    ? [
        ...(person.superAdmin ? (["superadmin"] as const) : []),
        ...person.roles.filter((role): role is Exclude<typeof role, "buyer"> => role !== "buyer"),
      ]
    : [];

  return (
    <Shell>
      <div className="space-y-6 px-4 py-5">
        <div>
          <p className="text-xs font-semibold tracking-widest text-gold uppercase">You</p>
          <h1 className="font-display text-4xl">Your Azantix</h1>
          <p className="mt-1 text-sm text-muted">
            {signedIn
              ? `Using ${ROLE_LABEL[activeRole]}. Account holds sign-out, roles, tickets, and the desk.`
              : "Signed out. Sign in is under Account."}
          </p>
          {heldBadges.length > 0 && (
            <ul className="mt-3 flex flex-wrap gap-2" aria-label="Your badges">
              {heldBadges.map((badge) => (
                <li key={badge}>
                  <VerifiedBadge kind={badge} />
                </li>
              ))}
            </ul>
          )}
        </div>

        <section className="space-y-2">
          <h2 className="font-display text-2xl">Tickets</h2>
          {held.length === 0 && <p className="text-sm text-muted">Nothing held yet. Marketplace is where you buy.</p>}
          {held.map((event) => (
            <Link key={event.slug} to="/tickets" className="block text-sm font-semibold">
              {event.title} · {event.when}
            </Link>
          ))}
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-2xl">Gig responses</h2>
          {mine.length === 0 && (
            <p className="text-sm text-muted">
              No bids yet. <Link to="/gigs" className="text-gold">Open calls</Link>
            </p>
          )}
          {mine.map(([id, response]) => {
            const gig = gigBy(id);
            const event = gig ? eventBy(gig.eventSlug) : undefined;
            if (!gig || !event) return null;
            return (
              <Link key={id} to="/gigs/$gigId" params={{ gigId: id }} className="block text-sm">
                {event.title} · {response.kind === "bid" ? `Bid ${zar(response.amount ?? gig.rate)}` : `Accepted ${zar(gig.rate)}`}
              </Link>
            );
          })}
        </section>

        <section className="space-y-3">
          <h2 className="font-display text-2xl">Crew on the roster</h2>
          {crew.map((person) => (
            <article key={person.id} className="rounded-2xl border border-line bg-surface p-4">
              <div className="flex gap-3">
                <img src={person.photo} alt={`${person.name} profile photo`} className="size-16 rounded-full object-cover" />
                <div>
                  <h3 className="font-semibold">{person.name}</h3>
                  <p className="text-sm text-muted">
                    {person.city} · {person.jobs} jobs · {person.rating.toFixed(1)} stars · {zar(person.dayRate)} / day
                  </p>
                </div>
              </div>
              <p className="mt-2 text-sm">{person.bio}</p>
              <ul className="mt-2 space-y-1 text-sm text-muted">
                {person.recent.map((job) => (
                  <li key={`${person.id}-${job.event}`}>
                    {job.event} · {job.role} · {job.date}
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-2xl">Following</h2>
          {followedArtists.length + followedVenues.length === 0 && <p className="text-sm text-muted">Follow an artist or venue from Home.</p>}
          {followedArtists.map((a) => (
            <Link key={a.slug} to="/artists/$slug" params={{ slug: a.slug }} className="block text-sm font-semibold">
              {a.name}
            </Link>
          ))}
          {followedVenues.map((v) => (
            <Link key={v.slug} to="/venues/$slug" params={{ slug: v.slug }} className="block text-sm font-semibold">
              {v.name}
            </Link>
          ))}
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-2xl">Saved</h2>
          {bookmarked.length === 0 && <p className="text-sm text-muted">Save a post from the feed.</p>}
          {bookmarked.map((event) => (
            <Link key={event.slug} to="/events/$slug" params={{ slug: event.slug }} className="block text-sm">
              {event.title}
            </Link>
          ))}
        </section>

        <Link to="/settings" className="inline-flex min-h-11 items-center text-sm font-semibold text-gold">
          Platform rates
        </Link>
      </div>
    </Shell>
  );
}
