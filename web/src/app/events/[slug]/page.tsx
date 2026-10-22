import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SaleDesk } from "@/components/sale-desk";
import { MemoryWall } from "@/components/memory-wall";
import { EventGallery } from "@/components/event-gallery";
import { Badge } from "@/components/ui";
import { InterestCount } from "@/components/interest-count";
import { EventShare } from "@/components/event-share";
import { StickyTickets } from "@/components/sticky-tickets";
import { FollowOrganiser } from "@/components/follow-organiser";
import { money, when } from "@/lib/api";
import { EventLineup } from "@/components/event-lineup";
import { fetchEvent } from "@/lib/server";

// Static at the edge: rebuilt at most every 30 s, so a rush of visitors is served by the CDN, not the API.
export const revalidate = 30;

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const event = await fetchEvent(slug);
  if (!event) return { title: "Event" };
  const date = when(event.startDateTime);
  const prices = (event.ticketTypes || []).map((t) => Number(t.price)).filter((n) => !Number.isNaN(n));
  const from = prices.length ? Math.min(...prices) : null;
  const price = from == null ? "" : from === 0 ? "Free" : `From ${money(from, event.currency || "ZAR")}`;
  const description = [date, `${event.venueName}, ${event.city}`, price].filter(Boolean).join(" · ");
  const canonical = `/events/${slug}`;
  return {
    title: `${event.title} · Azantix`,
    description,
    alternates: { canonical },
    openGraph: {
      title: event.title,
      description,
      url: canonical,
      type: "website",
      siteName: "Azantix",
    },
    twitter: {
      card: "summary_large_image",
      title: event.title,
      description,
    },
  };
}

export default async function EventPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const event = await fetchEvent(slug);
  if (!event) notFound();
  const maps = event.lat && event.lng ? `${event.lat},${event.lng}` : encodeURIComponent(`${event.venueName}, ${event.city}`);
  const uber = `https://m.uber.com/ul/?action=setPickup&dropoff[formatted_address]=${encodeURIComponent(event.venueName + ", " + event.city)}`;
  const bolt = `https://bolt.eu/en/`;
  const prices = (event.ticketTypes || []).filter((t) => !t.soldOut).map((t) => Number(t.price));
  const from = prices.length ? Math.min(...prices) : null;

  return (
    <div className="grid gap-8 pb-24 lg:grid-cols-[1.3fr_.7fr] md:pb-0">
      <div>
        <div className="overflow-hidden rounded-[1.4rem] border border-[var(--line)]">
          {event.bannerImageUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={event.bannerImageUrl} alt="" className="h-72 w-full object-cover" />
          )}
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
        <p className="mt-6 text-sm text-muted">CPA refunds: full cash 48h+ before doors, 50/50 inside 48h, credit inside 24h. {event.refundPolicy}</p>
        <div className="mt-6 flex flex-wrap gap-3 text-sm">
          {event.venueSlug && (
            <Link href={`/v/${event.venueSlug}`} className="text-gold underline">
              White-label venue page
            </Link>
          )}
          <a className="text-gold underline" href={uber} target="_blank" rel="noreferrer">
            Uber to the door
          </a>
          <a className="text-gold underline" href={bolt} target="_blank" rel="noreferrer">
            Bolt
          </a>
          <a className="text-gold underline" href={`https://maps.google.com/?q=${maps}`} target="_blank" rel="noreferrer">
            Maps
          </a>
          <Link href={`/stokvels/new?event=${event.slug}`} className="text-gold underline">
            Save with a stokvel
          </Link>
        </div>
        <EventGallery eventId={event.id} />
        <MemoryWall eventId={event.id} minors={event.ageRestriction === "none" || !event.ageRestriction} />
      </div>
      <div id="tickets">
        <SaleDesk event={event} />
      </div>
      <StickyTickets from={from} currency={event.currency || "ZAR"} />
    </div>
  );
}
