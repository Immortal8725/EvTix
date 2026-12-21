import Image from "next/image";
import type { Event } from "@/types/event";
import { EventActions } from "@/components/events/EventActions";
import { FlyerFrame, FlyerViewer } from "@/components/events/FlyerViewer";

export function EventCard({ event }: { event: Event }) {
  const date = johannesburg(event.startsAt);
  return (
    <article className="mx-auto w-full max-w-[430px] overflow-hidden rounded-[18px] bg-card text-paper">
      <header className="flex items-center gap-3 px-4 py-3">
        <span className="size-11 shrink-0 overflow-hidden rounded-full bg-gold p-0.5">
          {event.organizerLogoUrl ? (
            <Image src={event.organizerLogoUrl} alt="" width={44} height={44} className="size-10 rounded-full object-cover" />
          ) : (
            <span className="grid size-10 place-items-center rounded-full bg-page text-xs font-semibold">{initials(event.organizerName)}</span>
          )}
        </span>
        <div className="min-w-0">
          <h2 className="truncate text-base font-semibold">{event.title}</h2>
          <p className="truncate text-sm text-muted">By {event.organizerName}</p>
        </div>
      </header>
      <div className="relative aspect-[4/5] bg-page">
        <FlyerFrame title={event.title} flyerUrl={event.flyerUrl} />
        <span className="absolute left-3 top-3 grid min-h-11 min-w-11 place-items-center rounded-[14px] bg-gold px-2 text-center text-ink">
          <span className="text-[10px] font-semibold uppercase tracking-wide">{date.month}</span>
          <span className="text-lg font-semibold leading-none">{date.day}</span>
        </span>
        <FlyerViewer title={event.title} flyerUrl={event.flyerUrl} />
      </div>
      <EventActions event={event} />
    </article>
  );
}

function johannesburg(iso: string) {
  const date = new Date(iso);
  return {
    month: new Intl.DateTimeFormat("en-ZA", { month: "short", timeZone: "Africa/Johannesburg" }).format(date),
    day: new Intl.DateTimeFormat("en-ZA", { day: "numeric", timeZone: "Africa/Johannesburg" }).format(date),
  };
}

function initials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}
