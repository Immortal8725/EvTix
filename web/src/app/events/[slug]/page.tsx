import Link from "next/link";
import { notFound } from "next/navigation";
import { TicketPicker } from "@/components/ticket-picker";
import { MemoryWall } from "@/components/memory-wall";
import { Badge } from "@/components/ui";
import { InterestCount } from "@/components/interest-count";
import { when } from "@/lib/api";
import { fetchEvent } from "@/lib/server";

export const dynamic = "force-dynamic";

export default async function EventPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const event = await fetchEvent(slug);
  if (!event) notFound();
  const maps = event.lat && event.lng ? `${event.lat},${event.lng}` : encodeURIComponent(`${event.venueName}, ${event.city}`);
  const uber = `https://m.uber.com/ul/?action=setPickup&dropoff[formatted_address]=${encodeURIComponent(event.venueName + ", " + event.city)}`;
  const bolt = `https://bolt.eu/en/`;

  return (
    <div className="grid gap-8 lg:grid-cols-[1.3fr_.7fr]">
      <div>
        <div className="overflow-hidden rounded-[1.4rem] border border-[var(--line)]">
          {event.bannerImageUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={event.bannerImageUrl} alt="" className="h-72 w-full object-cover" />
          )}
        </div>
        <p className="mt-5 text-gold">{when(event.startDateTime)}</p>
        <h1 className="mt-1 font-display text-5xl">{event.title}</h1>
        <p className="mt-2 text-paper/65">
          {event.venueName} · {event.venueAddress} · {event.city}
          {event.country && event.country !== "ZA" ? ` · ${event.country}` : ""}
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Badge>{event.category}</Badge>
          <Badge tone="mute">{event.ageRestriction === "none" ? "All ages" : event.ageRestriction}</Badge>
          {event.organizer && <Badge tone="moss">{event.organizer.businessName}</Badge>}
          {event.campus && <Badge>Campus · {event.campus}</Badge>}
          {event.activity && <Badge tone="moss">{event.activity}</Badge>}
          {event.studentGated && <Badge>Campus only</Badge>}
          {event.musicRights && <Badge tone="mute">SAMRO / SAMPRA on checkout</Badge>}
        </div>
        <InterestCount eventId={event.id} count={event.interestedCount ?? 0} />
        <p className="mt-6 max-w-2xl whitespace-pre-wrap text-paper/80">{event.description}</p>
        <p className="mt-6 text-sm text-paper/50">CPA refunds: full cash 48h+ before doors, 50/50 inside 48h, credit inside 24h. {event.refundPolicy}</p>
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
          <Link href={`/stokvels`} className="text-gold underline">
            Save with a stokvel
          </Link>
        </div>
        <MemoryWall eventId={event.id} />
      </div>
      <TicketPicker event={event} />
    </div>
  );
}
