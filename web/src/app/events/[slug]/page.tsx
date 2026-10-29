import { FriendsGoing } from "@/components/friends-going";
import type { Metadata } from "next";
import { TrackingPixels } from "@/components/tracking-pixels";
import { UtmCapture } from "@/components/utm-capture";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Banner } from "@/components/banner";
import { SaleDesk } from "@/components/sale-desk";
import { MemoryWall } from "@/components/memory-wall";
import { EventGallery } from "@/components/event-gallery";
import { EventReviews } from "@/components/event-reviews";
import { EventSupport } from "@/components/event-support";
import { Badge } from "@/components/ui";
import { InterestCount } from "@/components/interest-count";
import { EventShare } from "@/components/event-share";
import { StickyTickets } from "@/components/sticky-tickets";
import { FollowOrganiser } from "@/components/follow-organiser";
import { money, when } from "@/lib/api";
import { EventLineup } from "@/components/event-lineup";
import { fetchEvent } from "@/lib/server";
import { LANDINGS, eventJsonLd, eventTitle, isPast, jsonLdScript, landingFor, shouldNoindex } from "@/lib/seo";
import { ROBOTS_INDEX, ROBOTS_NOINDEX } from "@/lib/robots";

// Static at the edge: rebuilt at most every 30 s, so a rush of visitors is served by the CDN, not the API.
export const revalidate = 30;

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const event = await fetchEvent(slug);
  if (!event || event.status === "taken_down") return { title: "Event", robots: { index: false } };
  const date = when(event.startDateTime);
  const prices = (event.ticketTypes || []).map((t) => Number(t.price)).filter((n) => !Number.isNaN(n));
  const from = prices.length ? Math.min(...prices) : null;
  const price = from == null ? "" : from === 0 ? "Free" : `From ${money(from, event.currency || "ZAR")}`;
  const description = [date, `${event.venueName}, ${event.city}`, price].filter(Boolean).join(" · ");
  const canonical = `/events/${slug}`;
  // The poster is the share image. Every upload gets a new URL; ?v= also busts caches when it changes in place.
  const v = event.posterVersion ? `v=${event.posterVersion}` : "";
  const image = event.bannerImageUrl
    ? `${event.bannerImageUrl}${v ? (event.bannerImageUrl.includes("?") ? "&" : "?") + v : ""}`
    : `/events/${encodeURIComponent(slug)}/og${v ? "?" + v : ""}`;
  return {
    title: { absolute: eventTitle(event) },
    description,
    alternates: { canonical },
    robots: shouldNoindex(event) ? ROBOTS_NOINDEX : ROBOTS_INDEX,
    openGraph: {
      title: eventTitle(event).replace(/ \| Azantix$/, ""),
      description,
      url: canonical,
      type: "website",
      siteName: "Azantix",
      images: [{ url: image, width: 1200, height: 630, alt: event.title }],
    },
    twitter: {
      card: "summary_large_image",
      title: event.title,
      description,
      images: [image],
    },
  };
}

export default async function EventPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const event = await fetchEvent(slug);
  if (!event || event.status === "taken_down") notFound();
  const past = isPast(event);
  const cityLanding = LANDINGS.find((l) => l.path.startsWith("/events/") && l.match(event)) || landingFor("/events/johannesburg");
  const maps = event.lat && event.lng ? `${event.lat},${event.lng}` : encodeURIComponent(`${event.venueName}, ${event.city}`);
  const uber =
    `https://m.uber.com/ul/?action=setPickup&pickup=my_location&dropoff[formatted_address]=${encodeURIComponent(event.venueName + ", " + event.city)}` +
    (event.lat && event.lng ? `&dropoff[latitude]=${event.lat}&dropoff[longitude]=${event.lng}` : "");
  // Bolt has no documented drop-off link, so we open Bolt and show the address to paste in.
  const bolt = `https://bolt.eu/en/`;
  const prices = (event.ticketTypes || []).filter((t) => !t.soldOut).map((t) => Number(t.price));
  const from = prices.length ? Math.min(...prices) : null;

  return (
    <div className="grid gap-8 pb-24 lg:grid-cols-[1.3fr_.7fr] md:pb-0">
      {!past && <TrackingPixels eventId={event.id} />}
      <UtmCapture />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(eventJsonLd(event)) }} />
      <div>
        {(past || event.status === "cancelled") && (
          <div className="mb-5 rounded-2xl border border-gold/40 bg-card p-4 text-sm">
            <p className="font-semibold">{event.status === "cancelled" ? "This event was cancelled." : "This event has already happened."}</p>
            <p className="mt-1 text-paper/75">
              See what&apos;s coming up:{" "}
              <Link className="text-gold underline" href={cityLanding?.path || "/"}>
                upcoming events{cityLanding ? ` in ${cityLanding.name}` : ""}
              </Link>{" "}
              or{" "}
              <Link className="text-gold underline" href="/">
                all events
              </Link>
              .
            </p>
          </div>
        )}
        <div className="overflow-hidden rounded-[1.4rem] border border-[var(--line)]">
          <Banner src={event.bannerImageUrl} title={event.title} size="hero" />
        </div>
        <p className="mt-5 text-gold">{when(event.startDateTime)}</p>
        <h1 className="mt-1 font-display text-5xl">{event.title}</h1>
        <p className="mt-2 text-muted">
          {event.venueName} · {event.venueAddress} · {event.city}
          {event.country && event.country !== "ZA" ? ` · ${event.country}` : ""}
        </p>
        <EventShare slug={event.slug} title={event.title} whenLabel={when(event.startDateTime)} venue={`${event.venueName}, ${event.city}`} />
        <div className="mt-3 flex flex-wrap gap-2">
          <Badge>{event.category}</Badge>
          <Badge tone="mute">{event.ageRestriction === "none" ? "All ages" : event.ageRestriction}</Badge>
          {event.organizer && <Badge tone="moss">{event.organizer.businessName}</Badge>}
          {event.campus && <Badge>Campus · {event.campus}</Badge>}
          {event.activity && <Badge tone="moss">{event.activity}</Badge>}
          {event.studentGated && <Badge>Campus only</Badge>}
          {event.musicRights && <Badge tone="mute">SAMRO / SAMPRA on checkout</Badge>}
          {event.soldOut && <Badge tone="danger">Sold out</Badge>}
        </div>
        <EventLineup eventId={event.id} />
        <FriendsGoing eventId={event.id} />
        <InterestCount eventId={event.id} slug={event.slug} count={event.interestedCount ?? 0} holders={event.holdersCount} />
        {event.organizer && (
          <FollowOrganiser
            organizerId={event.organizer.id}
            slug={event.organizer.slug}
            name={event.organizer.businessName}
            count={event.organizer.followerCount}
            following={event.organizer.following}
            returnPath={`/events/${event.slug}`}
          />
        )}
        <p className="mt-6 max-w-2xl whitespace-pre-wrap text-paper/80">{event.description}</p>
        <div className="mt-6 text-sm text-muted">
          <p className="font-semibold text-paper">Refunds</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">
            <li>More than 2 days before the doors open: your money back in full.</li>
            <li>Between 1 and 2 days before: half back in money, half as Azantix credit.</li>
            <li>Less than 1 day before: Azantix credit for the full amount.</li>
          </ul>
          {event.refundPolicy && <p className="mt-1">{event.refundPolicy}</p>}
        </div>
        <div className="mt-6 flex flex-wrap gap-3 text-sm">
          {event.venueSlug && (
            <Link href={`/v/${event.venueSlug}`} className="text-gold underline">
              More at this venue
            </Link>
          )}
          <a className="text-gold underline" href={uber} target="_blank" rel="noreferrer">
            Get an Uber there
          </a>
          <a className="text-gold underline" href={bolt} target="_blank" rel="noreferrer">
            Get a Bolt there
          </a>
          <span className="w-full text-xs text-muted">For Bolt, set the drop-off to {event.venueName}, {event.venueAddress}.</span>
          <a className="text-gold underline" href={`https://maps.google.com/?q=${maps}`} target="_blank" rel="noreferrer">
            Directions
          </a>
          <Link href={`/stokvels/new?event=${event.slug}`} className="text-gold underline">
            Save with a stokvel
          </Link>
        </div>
        <EventGallery eventId={event.id} />
        <MemoryWall eventId={event.id} minors={event.ageRestriction === "none" || !event.ageRestriction} />
        <EventReviews eventId={event.id} />
        <EventSupport eventId={event.id} organiser={event.organizer} />
      </div>
      <div id="tickets">
        <SaleDesk event={event} />
      </div>
      <StickyTickets
        from={from}
        currency={event.currency || "ZAR"}
        status={event.status}
        soldOut={event.soldOut}
        startDateTime={event.startDateTime}
        endDateTime={event.endDateTime}
      />
    </div>
  );
}
