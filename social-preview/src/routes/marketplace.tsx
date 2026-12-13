import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Shell } from "@/components/azantix/shell";
import { CITIES, events, venueBy } from "@/lib/azantix/data";
import { ticketTotal, zar } from "@/lib/azantix/money";
import { useAz } from "@/lib/azantix/store";

export const Route = createFileRoute("/marketplace")({ component: Marketplace });

function Marketplace() {
  const [city, setCity] = useState("All");
  const fee = useAz((s) => s.settings.ticketFeePercent);
  const list = useMemo(() => {
    const rows = city === "All" ? events : events.filter((e) => e.city === city);
    return [...rows].sort((a, b) => a.price - b.price);
  }, [city]);

  return (
    <Shell>
      <div className="space-y-4 px-4 py-5">
        <div>
          <p className="text-xs font-semibold tracking-widest text-gold uppercase">Tickets</p>
          <h1 className="font-display text-4xl">Marketplace</h1>
          <p className="mt-1 text-sm text-muted">Browse what is on sale. Social noise stays on Home.</p>
        </div>
        <div className="flex gap-2 overflow-x-auto" role="group" aria-label="City">
          {["All", ...CITIES].map((name) => (
            <button
              key={name}
              type="button"
              aria-pressed={city === name}
              onClick={() => setCity(name)}
              className={`min-h-11 shrink-0 rounded-full px-4 text-sm font-semibold ${
                city === name ? "bg-gold text-ink" : "border border-line"
              }`}
            >
              {name}
            </button>
          ))}
        </div>
        <ul className="space-y-4">
          {list.map((event) => {
            const venue = venueBy(event.venueSlug);
            const total = ticketTotal(event.price, fee);
            return (
              <li key={event.slug}>
                <article className="overflow-hidden rounded-2xl border border-line bg-surface">
                  <Link to="/events/$slug" params={{ slug: event.slug }}>
                    <div className="cover-frame bg-raised">
                      <img src={event.image} alt="" className="h-full w-full object-cover" />
                    </div>
                  </Link>
                  <div className="space-y-2 p-4">
                    <h2 className="font-display text-2xl">{event.title}</h2>
                    <p className="text-sm text-muted">
                      {event.when} · {venue?.name} · {event.city}
                    </p>
                    <p className="text-lg font-semibold">{event.price === 0 ? "Free" : zar(total.total)}</p>
                    {event.price > 0 && (
                      <p className="text-xs text-muted">
                        Includes {zar(total.fee)} platform fee ({fee}%)
                      </p>
                    )}
                    <Link
                      to="/events/$slug"
                      params={{ slug: event.slug }}
                      className="inline-flex min-h-11 items-center rounded-full bg-gold px-5 text-sm font-semibold text-ink"
                    >
                      {event.price === 0 ? "View" : "Tickets"}
                    </Link>
                  </div>
                </article>
              </li>
            );
          })}
        </ul>
      </div>
    </Shell>
  );
}
