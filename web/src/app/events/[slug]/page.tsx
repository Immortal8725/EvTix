import { FriendsGoing } from "@/components/friends-going";
import { GetDirectionsLink } from "@/components/get-directions-link";
import type { Metadata } from "next";
import { TrackingPixels } from "@/components/tracking-pixels";
import { UtmCapture } from "@/components/utm-capture";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CampusEventFallback } from "@/components/campus-event-fallback";
import { Banner } from "@/components/banner";
import { SaleDesk } from "@/components/sale-desk";
import { MemoryWall } from "@/components/memory-wall";
import { EventCommunityPhotos } from "@/components/event-community-photos";
import { EventGallery } from "@/components/event-gallery";
import { EventReviews } from "@/components/event-reviews";
import { EventRatingSummary, OrganiserRatingBadge, RatingsReviews } from "@/components/ratings-reviews";
import { VerifiedBadge } from "@/components/verified-badge";
import { PlanWithFriendsButton, SendEventButton } from "@/components/social-phases-ui";
import { EventSupport } from "@/components/event-support";
import { Badge } from "@/components/ui";
import { EventLikeButton } from "@/components/event-like-button";
import { InterestCount } from "@/components/interest-count";
import { EventShare } from "@/components/event-share";
import { StickyTickets } from "@/components/sticky-tickets";
import { FollowOrganiser } from "@/components/follow-organiser";
import { when } from "@/lib/api";
import { EventLineup } from "@/components/event-lineup";
import { fetchActivitySessions, fetchEvent } from "@/lib/server";
import { LANDINGS, breadcrumbJsonLd, eventCrumbs, eventDescription, eventJsonLd, eventTitle, isPast, jsonLdScript, landingFor, pageAlternates, sastDateTime, shouldNoindex } from "@/lib/seo";
import { ROBOTS_INDEX, ROBOTS_NOINDEX } from "@/lib/robots";
import { T } from "@/lib/i18n";
import { ExternalTickets } from "@/components/external-tickets";
import { isDropIn, isExternal, isJunk } from "@/lib/listing";
import { isRecurring, repeatBadge, repeatUntilLabel, upcomingSessions } from "@/lib/recurring";

// Static at the edge: rebuilt at most every 30 s, so a rush of visitors is served by the CDN, not the API.
export const revalidate = 30;

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const event = await fetchEvent(slug);
  if (!event || event.status === "taken_down") return { title: "Event", robots: { index: false } };
  const description = eventDescription(event);
  const canonical = `/events/${slug}`;
  // The poster is the share image. Every upload gets a new URL; ?v= also busts caches when it changes in place.
  const v = event.posterVersion ? `v=${event.posterVersion}` : "";
  const image = event.bannerImageUrl
    ? `${event.bannerImageUrl}${v ? (event.bannerImageUrl.includes("?") ? "&" : "?") + v : ""}`
    : `/events/${encodeURIComponent(slug)}/og${v ? "?" + v : ""}`;
  return {
    title: { absolute: eventTitle(event) },
    description,
    alternates: pageAlternates(canonical),
    // Test entries ("one" at a venue called "gen") stay reachable but out of search results.
    robots: shouldNoindex(event) || isJunk(event) ? ROBOTS_NOINDEX : ROBOTS_INDEX,
    openGraph: {
      title: eventTitle(event).replace(/ \| Azantix$/, ""),
      description,
      url: canonical,
      type: "website",
      siteName: "Azantix",
      locale: "en_ZA",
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

function activityWhen(value: string) {
  return new Intl.DateTimeFormat("en-ZA", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Johannesburg" }).format(new Date(value));
}

export default async function EventPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const event = await fetchEvent(slug);
  if (!event) return <CampusEventFallback slug={slug} />;
  if (event.status === "taken_down") notFound();
  const past = isPast(event);
  const crumbs = eventCrumbs(event);
  // Event data is left out (not faked) when the start date is unusable; the breadcrumb always goes in.
  const jsonLd = [eventJsonLd(event), breadcrumbJsonLd(crumbs)].filter(Boolean);
  const cityLanding = LANDINGS.find((l) => l.path.startsWith("/events/") && l.match(event)) || landingFor("/events/johannesburg");
  const uber =
    `https://m.uber.com/ul/?action=setPickup&pickup=my_location&dropoff[formatted_address]=${encodeURIComponent(event.venueName + ", " + event.city)}` +
    (event.lat && event.lng ? `&dropoff[latitude]=${event.lat}&dropoff[longitude]=${event.lng}` : "");
  // Bolt has no documented drop-off link, so we open Bolt and show the address to paste in.
  const bolt = `https://bolt.eu/en/`;
  const external = isExternal(event);
  const dropIn = isDropIn(event);
  // Any event with a repeat rule (ticketed, free, church, external or drop-in) shows its recurring schedule.
  const repeatingActivity = isRecurring(event);
  const dates = repeatingActivity ? await fetchActivitySessions(event.id) : [];
  const dateLabel = dropIn ? activityWhen(event.startDateTime) : when(event.startDateTime);
  const prices = external ? [] : (event.ticketTypes || []).filter((t) => !t.soldOut).map((t) => Number(t.price));
  const from = prices.length ? Math.min(...prices) : null;

  return (
    <div className="-mx-4 -mt-6 grid w-auto gap-6 pb-44 md:mx-auto md:max-w-5xl md:grid-cols-[1.25fr_.75fr] md:gap-8 md:px-4 md:pt-6 md:pb-0">
      {!past && <TrackingPixels eventId={event.id} />}
      <UtmCapture />
      {jsonLd.map((d, i) => (
        <script key={i} type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(d) }} />
      ))}
      <div>
        <nav aria-label="Breadcrumb" className="mb-4 text-sm text-muted">
          <ol className="flex flex-wrap items-center gap-x-2">
            {crumbs.map((c, i) => (
              <li key={c.path} className="flex items-center gap-x-2">
                {i > 0 && <span aria-hidden="true">/</span>}
                {i === crumbs.length - 1 ? <span aria-current="page" className="text-paper/80">{c.name}</span> : <Link href={c.path} className="hover:text-gold">{c.name}</Link>}
              </li>
            ))}
          </ol>
        </nav>
        {((past && !repeatingActivity) || event.status === "cancelled") && (
          <div className="mx-4 mb-3 mt-3 rounded-2xl border border-gold/40 bg-card p-4 text-sm md:mx-0 md:mt-0">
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
        {/* Azantix identity: the event as a social post. The organiser sits in a post header with a gold story ring, the poster runs edge to edge on phones. */}
        {!external && event.organizer && (
          <div className="flex items-center gap-3 px-4 py-3 md:px-0 md:pt-0">
            <Link href={event.organizer.slug ? `/o/${event.organizer.slug}` : "#"} className="flex size-9 shrink-0 items-center justify-center rounded-full bg-gold p-0.5" aria-hidden="true" tabIndex={-1}>
              <span className="flex size-full items-center justify-center rounded-full border-2 border-[var(--bg)] bg-input text-xs font-semibold text-paper">{event.organizer.businessName.trim().charAt(0).toUpperCase()}</span>
            </Link>
            <div className="min-w-0">
              <span className="flex min-w-0 items-center gap-1.5">
              {event.organizer.slug ? (
                <Link href={`/o/${event.organizer.slug}`} className="block truncate text-sm font-semibold text-paper hover:text-gold">{event.organizer.businessName}</Link>
              ) : (
                <p className="truncate text-sm font-semibold text-paper">{event.organizer.businessName}</p>
              )}
              <VerifiedBadge verified={event.organizer.isVerified} showLabel={false} label="Verified organiser" />
              </span>
              <p className="truncate text-xs text-muted">{event.venueName}, {event.city}</p>
            </div>
            <OrganiserRatingBadge eventId={event.id} />
          </div>
        )}
        <div className="overflow-hidden bg-input md:rounded-2xl md:border md:border-[var(--line)]">
          <Banner src={event.bannerImageUrl} title={event.title} size="hero" />
        </div>
        <div className="px-4 md:px-0">
        <p className="mt-4 text-sm font-semibold text-gold">{dropIn ? dateLabel : sastDateTime(event.startDateTime)}</p>
        <h1 className="mt-1 font-display text-3xl md:text-4xl">{event.title}</h1>
        <EventRatingSummary eventId={event.id} />
        <p className="mt-2 text-sm text-muted">
          {event.venueName} · {event.venueAddress} · {event.city}
          {event.country && event.country !== "ZA" ? ` · ${event.country}` : ""}
        </p>
        <EventShare slug={event.slug} title={event.title} whenLabel={dateLabel} venue={`${event.venueName}, ${event.city}`} />
        <div className="mt-3 flex flex-wrap gap-2">
          <Badge>{event.category}</Badge>
          <Badge tone="mute">{event.ageRestriction === "none" ? <T k="event.allAges" /> : event.ageRestriction}</Badge>
          {external ? <Badge tone="mute"><T k="event.soldElsewhereShort" /></Badge> : event.organizer && <Badge tone="moss">{event.organizer.businessName}</Badge>}
          {event.campus && <Badge>Campus · {event.campus}</Badge>}
          {event.activity && <Badge tone="moss">{event.activity}</Badge>}
          {event.studentGated && <Badge><T k="event.campusOnly" /></Badge>}
          {dropIn && <Badge tone="moss">No tickets needed</Badge>}
          {repeatingActivity && <span data-testid="repeat-badge"><Badge>{repeatBadge(event)}</Badge></span>}
          {!external && !dropIn && event.musicRights && <Badge tone="mute">SAMRO / SAMPRA on checkout</Badge>}
          {!external && !dropIn && event.soldOut && <Badge tone="danger"><T k="event.soldOut" /></Badge>}
        </div>
        <EventLineup eventId={event.id} />
        <FriendsGoing eventId={event.id} />
        <EventLikeButton key={event.id} eventId={event.id} />
        <InterestCount eventId={event.id} slug={event.slug} count={event.interestedCount ?? 0} holders={event.holdersCount} />
        {/* External listings are posted by Azantix, not the event's organiser, so there is nobody here to follow. */}
        {!external && event.organizer && (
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
        {dropIn ? null : external ? (
          <p className="mt-6 text-sm text-muted"><T k="event.soldElsewhere" /> Refunds and entry rules are the seller&apos;s.</p>
        ) : (
        <div className="mt-6 text-sm text-muted">
          <p className="font-semibold text-paper"><T k="event.refunds" /></p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">
            <li><T k="event.refund1" /></li>
            <li><T k="event.refund2" /></li>
            <li><T k="event.refund3" /></li>
          </ul>
          {event.refundPolicy && <p className="mt-1">{event.refundPolicy}</p>}
        </div>
        )}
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
          <GetDirectionsLink
            lat={event.lat}
            lng={event.lng}
            mapsUrl={event.mapsUrl}
            venue={[event.venueName, event.venueAddress].filter(Boolean).join(", ")}
            city={event.city}
          />
          {!external && !dropIn && (
            <Link href={`/stokvels/new?event=${event.slug}`} className="text-gold underline">
              Save with a stokvel
            </Link>
          )}
          <PlanWithFriendsButton eventId={event.id} eventTitle={event.title} eventSlug={event.slug} />
          <SendEventButton eventId={event.id} eventTitle={event.title} returnPath={"/events/" + event.slug} />
        </div>
        <EventGallery eventId={event.id} />
        {!external && event.status === "published" && <EventCommunityPhotos key={event.id} eventId={event.id} />}
        <MemoryWall eventId={event.id} readOnly />
        <RatingsReviews path={"/api/v1/events/" + event.id + "/ratings"} subjectName={event.title} kind="event" />
        <EventReviews eventId={event.id} hideWhenEmpty />
        {!external && !dropIn && <EventSupport eventId={event.id} organiser={event.organizer} />}
        </div>
      </div>
      <div id={dropIn ? "activity-dates" : "tickets"} className="px-4 md:px-0">
        {dropIn ? (
          <section className="rounded-2xl border border-line bg-card p-5" aria-label="Activity dates">
            <h2 className="font-display text-2xl">Activity dates</h2>
            <p className="mt-2 text-sm text-muted">No booking or checkout. Times are shown in South African time.</p>
            {event.status === "cancelled" ? <p className="mt-4">This activity was cancelled.</p> :
              !repeatingActivity ? <p className="mt-4">{dateLabel}</p> :
              dates === null ? <p className="mt-4">The schedule is temporarily unavailable. Check again before travelling.</p> :
              dates.length ? (
                <ul className="mt-4 space-y-2">
                  {dates.map((d) => <li key={d.id}>{activityWhen(d.startsAt)}{d.status === "cancelled" && <strong> · Cancelled</strong>}</li>)}
                </ul>
              ) : <p className="mt-4">There aren’t any upcoming dates listed.</p>}
          </section>
        ) : (
          <>
          {repeatingActivity && (
            <section className="mb-4 rounded-2xl border border-line bg-card p-5" aria-label="Upcoming dates" data-testid="recurring-dates">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-2xl">Upcoming dates</h2>
                <span className="rounded-full border border-gold/60 px-2 py-0.5 text-xs font-semibold text-gold">{repeatBadge(event)}</span>
              </div>
              <p className="mt-1 text-sm text-muted">{repeatUntilLabel(event)} · South African time</p>
              {dates === null ? <p className="mt-3 text-sm">The schedule is temporarily unavailable. Check again before travelling.</p> :
                upcomingSessions(dates).length ? (
                  <ul className="mt-3 space-y-1.5 text-sm">
                    {upcomingSessions(dates).map((d) => <li key={d.id}>{activityWhen(d.startsAt)}</li>)}
                  </ul>
                ) : <p className="mt-3 text-sm">Next: {dateLabel}</p>}
            </section>
          )}
          {external ? (
          <ExternalTickets
            title={event.title}
            listingType={event.listingType}
            externalTicketUrl={event.externalTicketUrl}
            externalTicketLabel={event.externalTicketLabel}
            sourceNote={event.externalSourceNote}
            ended={past}
            cancelled={event.status === "cancelled"}
          />
          ) : (
          <SaleDesk event={event} />
          )}
          </>
        )}
      </div>
      {!dropIn && <StickyTickets
        from={from}
        currency={event.currency || "ZAR"}
        status={event.status}
        soldOut={event.soldOut}
        startDateTime={event.startDateTime}
        endDateTime={event.endDateTime}
        listingType={event.listingType}
        externalTicketUrl={event.externalTicketUrl}
        externalTicketLabel={event.externalTicketLabel}
      />}
    </div>
  );
}
