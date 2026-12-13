import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Shell } from "@/components/azantix/shell";
import { eventBy, events, stallBy } from "@/lib/azantix/data";
import { zar } from "@/lib/azantix/money";
import { EMPTY_BOOKINGS, sessionPerson, useAz } from "@/lib/azantix/store";

export const Route = createFileRoute("/vendors/$slug")({ component: StallPage });

function StallPage() {
  const { slug } = Route.useParams();
  const stall = stallBy(slug);
  const person = useAz(sessionPerson);
  const book = useAz((s) => s.bookStall);
  const bookings = useAz((s) => s.bookings ?? EMPTY_BOOKINGS);
  const [eventSlug, setEventSlug] = useState(events[0]?.slug ?? "");
  const canBook = !!person && (person.superAdmin || person.activeRole === "organizer");

  if (!stall) {
    return (
      <Shell>
        <p className="px-4 py-8 text-muted">That stall is not listed.</p>
      </Shell>
    );
  }

  const mine = bookings.filter((item) => item.stallSlug === stall.slug);

  return (
    <Shell>
      <article className="space-y-4 px-4 py-5">
        <img src={stall.photo} alt="" className="cover-frame w-full rounded-2xl object-cover" />
        <p className="text-xs font-semibold tracking-widest text-gold uppercase">{stall.kind}</p>
        <h1 className="font-display text-4xl">{stall.name}</h1>
        <p className="text-sm text-muted">
          {stall.city} · {zar(stall.rate)} a day
        </p>
        <p>{stall.blurb}</p>
        {canBook && (
          <form
            className="space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              book(stall.slug, stall.name, eventSlug);
            }}
          >
            <label className="block text-sm">
              Event
              <select
                value={eventSlug}
                onChange={(event) => setEventSlug(event.target.value)}
                className="mt-1 min-h-11 w-full rounded-xl border border-line bg-raised px-3"
              >
                {events.map((event) => (
                  <option key={event.slug} value={event.slug}>
                    {event.title}
                  </option>
                ))}
              </select>
            </label>
            <button type="submit" className="min-h-11 rounded-full bg-gold px-5 text-sm font-semibold text-ink">
              Request stall
            </button>
          </form>
        )}
        {!canBook && <p className="text-sm text-muted">Switch to Organiser to book this stall.</p>}
        <ul className="space-y-1 text-sm">
          {mine.map((item) => (
            <li key={item.id}>
              Requested for {eventBy(item.eventSlug)?.title} by {item.byName}
            </li>
          ))}
        </ul>
      </article>
    </Shell>
  );
}
