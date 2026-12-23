import { createFileRoute, Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { Shell } from "@/components/azantix/shell";
import { Attendance, FollowButton, Stars } from "@/components/azantix/pieces";
import { ReviewBox } from "@/components/azantix/review-box";
import { DemandReport } from "@/components/azantix/demand-report";
import { artistBy, eventBy, gigs, seedReviews, venueBy } from "@/lib/azantix/data";
import { eventDemand } from "@/lib/azantix/demand";
import { ticketTotal, zar } from "@/lib/azantix/money";
import { EMPTY_PASSES, sessionPerson, useAz } from "@/lib/azantix/store";

export const Route = createFileRoute("/events/$slug")({ component: EventPage });

function EventPage() {
  const { slug } = Route.useParams();
  const event = eventBy(slug);
  const fee = useAz((s) => s.settings.ticketFeePercent);
  const hold = useAz((s) => s.holdTicket);
  const person = useAz(sessionPerson);
  const pass = useAz((s) => (s.passes ?? EMPTY_PASSES).find((item) => item.eventSlug === slug));

  if (!event) {
    return (
      <Shell>
        <p className="px-4 py-8 text-muted">That event is not listed.</p>
      </Shell>
    );
  }

  const artist = artistBy(event.artistSlug);
  const venue = venueBy(event.venueSlug);
  const calls = gigs.filter((g) => g.eventSlug === event.slug);
  const money = ticketTotal(event.price, fee);
  const reviews = seedReviews[event.slug] ?? [];

  return (
    <Shell>
      <article>
        <div className="post-frame bg-raised">
          <img src={event.image} alt={`${event.title} in ${event.city}`} className="h-full w-full object-cover" />
        </div>
        <div className="space-y-4 px-4 py-5">
          <p className="text-xs font-semibold tracking-widest text-gold uppercase">{event.city}</p>
          <h1 className="font-display text-4xl">{event.title}</h1>
          <p className="text-muted">{event.when}</p>
          <p>{event.caption}</p>
          <Attendance event={event} />
          {artist && (
            <div className="flex items-center gap-3">
              <Link to="/artists/$slug" params={{ slug: artist.slug }} className="font-semibold">
                {artist.name}
              </Link>
              <FollowButton followKey={`artist:${artist.slug}`} name={artist.name} />
            </div>
          )}
          {venue && (
            <Link to="/venues/$slug" params={{ slug: venue.slug }} className="block text-sm text-muted">
              {venue.name} · {venue.address}
            </Link>
          )}
          <section className="rounded-2xl border border-line bg-surface p-4">
            <h2 className="font-display text-2xl">Tickets</h2>
            <p className="mt-1 text-lg font-semibold">{event.price === 0 ? "Free entry" : zar(money.total)}</p>
            {event.price > 0 && (
              <p className="text-sm text-muted">
                {zar(money.price)} plus {zar(money.fee)} platform fee
              </p>
            )}
            {pass ? (
              <p className="mt-3 text-sm font-semibold text-gold">
                Paid {zar(pass.paid)}. Door code <span className="font-mono tracking-widest">{pass.code}</span>
                {pass.status === "used" ? " · scanned" : ""}
              </p>
            ) : person ? (
              <button
                type="button"
                className="mt-3 min-h-11 rounded-full bg-gold px-5 text-sm font-semibold text-ink"
                onClick={() => {
                  hold(event.slug);
                  toast.success(event.price === 0 ? "You're on the list" : "Paid. Your door code is on the ticket.");
                }}
              >
                {event.price === 0 ? "Join the list" : `Pay ${zar(money.total)}`}
              </button>
            ) : (
              <Link to="/login" className="mt-3 inline-flex min-h-11 items-center rounded-full bg-gold px-5 text-sm font-semibold text-ink">
                Sign in to buy
              </Link>
            )}
          </section>
          {calls.length > 0 && (
            <section className="space-y-2">
              <h2 className="font-display text-2xl">Open crew calls</h2>
              {calls.map((gig) => (
                <Link key={gig.id} to="/gigs/$gigId" params={{ gigId: gig.id }} className="block text-sm text-gold">
                  {gig.role} · {zar(gig.rate)}
                </Link>
              ))}
            </section>
          )}
          <section className="space-y-2">
            <h2 className="font-display text-2xl">Reviews</h2>
            {reviews.map((review) => (
              <div key={review.id} className="rounded-2xl border border-line p-3 text-sm">
                <Stars value={review.rating} /> <span className="font-semibold">{review.name}</span>
                <p className="mt-1">{review.text}</p>
              </div>
            ))}
            <ReviewBox target={`event:${event.slug}`} />
          </section>
          {person && (person.superAdmin || person.roles.includes("organizer")) && eventDemand[event.slug] && (
            <DemandReport
              title="This night"
              note="New, returning, and regulars. No name attached."
              kpis={[
                { label: "Tickets", value: String(eventDemand[event.slug].once + eventDemand[event.slug].returning + eventDemand[event.slug].regulars) },
                {
                  label: "Came before",
                  value: `${Math.round(((eventDemand[event.slug].returning + eventDemand[event.slug].regulars) / (eventDemand[event.slug].once + eventDemand[event.slug].returning + eventDemand[event.slug].regulars)) * 100)}%`,
                },
              ]}
              bars={[
                { label: "First time here", value: eventDemand[event.slug].once },
                { label: "Been before", value: eventDemand[event.slug].returning },
                { label: "Regulars", value: eventDemand[event.slug].regulars },
              ]}
              trend={eventDemand[event.slug].trend}
              trendLabel="Sales building"
            />
          )}
        </div>
      </article>
    </Shell>
  );
}
