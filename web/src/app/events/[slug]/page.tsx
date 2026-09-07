import { notFound } from "next/navigation";
import { TicketPicker } from "@/components/ticket-picker";
import { Badge } from "@/components/ui";
import { when } from "@/lib/api";
import { fetchEvent } from "@/lib/server";

export const dynamic = "force-dynamic";

export default async function EventPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const event = await fetchEvent(slug);
  if (!event) notFound();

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
        </p>
        <div className="mt-3 flex gap-2">
          <Badge>{event.category}</Badge>
          <Badge tone="mute">{event.ageRestriction === "none" ? "All ages" : event.ageRestriction}</Badge>
          {event.organizer && <Badge tone="moss">{event.organizer.businessName}</Badge>}
        </div>
        <p className="mt-6 max-w-2xl whitespace-pre-wrap text-paper/80">{event.description}</p>
        <p className="mt-6 text-sm text-paper/50">Refunds: {event.refundPolicy}</p>
      </div>
      <TicketPicker event={event} />
    </div>
  );
}
