import { createFileRoute, Link } from "@tanstack/react-router";
import { lazy, Suspense, useMemo, useState } from "react";
import { Shell } from "@/components/azantix/shell";
import { CITIES, artists, artistBy, events, eventBy, venueBy, venues } from "@/lib/azantix/data";
import { areasIn, artistDemand, cityCenters, eventDemand, frequencyFor, pinsIn } from "@/lib/azantix/demand";
import { DemandReport } from "@/components/azantix/demand-report";
import { EMPTY_PASSES, sessionPerson, useAz } from "@/lib/azantix/store";

const CityMap = lazy(() => import("@/components/azantix/city-map").then((mod) => ({ default: mod.CityMap })));

export const Route = createFileRoute("/plan")({ component: PlanPage });

function PlanPage() {
  const person = useAz(sessionPerson);
  const passes = useAz((s) => s.passes ?? EMPTY_PASSES);
  const [city, setCity] = useState<(typeof CITIES)[number]>("Johannesburg");
  const [panel, setPanel] = useState<"map" | "data">("map");
  const allowed = !!person && (person.superAdmin || person.roles.includes("organizer"));

  const view = useMemo(() => {
    const device = passes.filter((pass) => events.find((event) => event.slug === pass.eventSlug)?.city === city).length;
    const areas = areasIn(city).map((area) => ({ ...area }));
    if (device > 0 && areas.length > 0) {
      const hottest = areas.reduce((best, area) => (area.buyers > best.buyers ? area : best));
      hottest.buyers += device;
    }
    const hot = areas.reduce((best, area) => (area.buyers > best.buyers ? area : best));
    const pins = pinsIn(city)
      .map((pin) => {
        const venue = venueBy(pin.slug);
        if (!venue) return null;
        const ride = Math.hypot((pin.lat - hot.lat) * 111, (pin.lng - hot.lng) * 85);
        return { ...pin, name: venue.name, ride };
      })
      .filter((pin): pin is NonNullable<typeof pin> => !!pin);
    const nearest = pins.reduce<(typeof pins)[number] | null>((best, pin) => (!best || pin.ride < best.ride ? pin : best), null);
    const advice = !nearest
      ? `No listed venue in ${city}. The dots sit thickest around ${hot.name}.`
      : nearest.ride < 4
        ? `${nearest.name} sits in the heat around ${hot.name}.`
        : `${hot.name} has the most buyers. ${nearest.name} is a ride away. A room closer to ${hot.name} would catch more of them.`;
    return { areas, pins, hot, advice, device };
  }, [city, passes]);

  if (!allowed) {
    return (
      <Shell>
        <div className="space-y-3 px-4 py-8">
          <h1 className="font-display text-4xl">Where to play</h1>
          <p className="text-sm text-muted">Organisers use this map to place the next night. Switch to Organiser, or ask a superadmin to grant it.</p>
        </div>
      </Shell>
    );
  }

  return (
    <Shell>
      <div className="space-y-5 px-4 py-5">
        <div>
          <p className="text-xs font-semibold tracking-widest text-gold uppercase">Organiser</p>
          <h1 className="font-display text-4xl">Where to play</h1>
          <p className="mt-1 text-sm text-muted">Dots only. No name, no number, no street, no IP. Each dot is a cluster in a suburb, never a person.</p>
        </div>

        <div className="flex flex-wrap gap-2" role="group" aria-label="View">
          <button type="button" aria-pressed={panel === "map"} onClick={() => setPanel("map")} className={`min-h-11 rounded-full px-4 text-sm font-semibold ${panel === "map" ? "bg-gold text-ink" : "border border-line"}`}>
            Map
          </button>
          <button type="button" aria-pressed={panel === "data"} onClick={() => setPanel("data")} className={`min-h-11 rounded-full px-4 text-sm font-semibold ${panel === "data" ? "bg-gold text-ink" : "border border-line"}`}>
            Data
          </button>
        </div>

        <div className="flex flex-wrap gap-2" role="group" aria-label="City">
          {CITIES.map((item) => (
            <button
              key={item}
              type="button"
              aria-pressed={city === item}
              onClick={() => setCity(item)}
              className={`min-h-11 rounded-full px-4 text-sm font-semibold ${city === item ? "bg-gold text-ink" : "border border-line"}`}
            >
              {item}
            </button>
          ))}
        </div>

        {panel === "data" ? <OneSubject /> : (
          <>
            <div className="overflow-hidden rounded-2xl border border-line bg-surface">
              <Suspense fallback={<div className="grid h-80 place-items-center text-sm text-muted">Loading the map</div>}>
                <CityMap
                  center={[cityCenters[city].lat, cityCenters[city].lng]}
                  dots={view.areas.map((area) => ({ ...area, strong: area.id === view.hot.id }))}
                  pins={view.pins}
                />
              </Suspense>
            </div>

            <p className="text-sm">{view.advice}</p>
            {view.device > 0 && <p className="text-sm text-muted">{view.device} sales on this device were added as dots in {city}. Still no person attached.</p>}

            <section className="space-y-2">
              <h2 className="font-display text-2xl">Venues</h2>
              {view.pins.length === 0 && <p className="text-sm text-muted">None listed in {city}.</p>}
              {view.pins.map((pin) => (
                <Link key={pin.slug} to="/venues/$slug" params={{ slug: pin.slug }} className="block text-sm font-semibold">
                  {pin.name}
                  <span className="font-normal text-muted"> · square on the map</span>
                </Link>
              ))}
            </section>

            <section>
              <h2 className="font-display text-2xl">Suburb counts</h2>
              <table className="mt-2 w-full text-left text-sm">
                <caption className="sr-only">Approximate buyer clusters by suburb. No identities.</caption>
                <thead>
                  <tr className="text-muted">
                    <th className="py-1 font-medium">Suburb</th>
                    <th className="py-1 font-medium">Dots</th>
                  </tr>
                </thead>
                <tbody>
                  {[...view.areas]
                    .sort((a, b) => b.buyers - a.buyers)
                    .map((area) => (
                      <tr key={area.id} className="border-t border-line">
                        <td className="py-2">{area.name}</td>
                        <td className="py-2">about {Math.round(area.buyers / 10) * 10}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </section>
          </>
        )}
      </div>
    </Shell>
  );
}

function OneSubject() {
  const [kind, setKind] = useState<"event" | "artist" | "venue">("event");
  const options =
    kind === "event"
      ? events.map((item) => ({ slug: item.slug, label: item.title }))
      : kind === "artist"
        ? artists.map((item) => ({ slug: item.slug, label: item.name }))
        : venues.map((item) => ({ slug: item.slug, label: item.name }));
  const [slug, setSlug] = useState(options[0]?.slug ?? "");
  const current = options.some((item) => item.slug === slug) ? slug : options[0]?.slug;

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-line bg-surface p-3">
        <p className="px-1 text-[11px] font-semibold tracking-wide text-muted uppercase">Report</p>
        <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="What to open">
          {(["event", "artist", "venue"] as const).map((item) => (
            <button
              key={item}
              type="button"
              aria-pressed={kind === item}
              onClick={() => {
                setKind(item);
                setSlug("");
              }}
              className={`min-h-11 rounded-full px-4 text-sm font-semibold capitalize ${kind === item ? "bg-gold text-ink" : "border border-line"}`}
            >
              {item}
            </button>
          ))}
        </div>
        <label className="mt-3 block text-sm">
          <span className="sr-only">Select one</span>
          <select
            value={current}
            onChange={(event) => setSlug(event.target.value)}
            className="min-h-11 w-full rounded-xl border border-line bg-raised px-3"
          >
            {options.map((item) => (
              <option key={item.slug} value={item.slug}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
        <p className="mt-2 px-1 text-xs text-muted">Counts and rates only. No name, number, or IP.</p>
      </div>
      {current && kind === "event" && <EventStack slug={current} />}
      {current && kind === "artist" && <ArtistStack slug={current} />}
      {current && kind === "venue" && <VenueStack slug={current} />}
    </div>
  );
}

function EventStack({ slug }: { slug: string }) {
  const event = eventBy(slug);
  const night = eventDemand[slug];
  if (!event || !night) return null;
  const venue = venueBy(event.venueSlug);
  const artist = artistBy(event.artistSlug);
  const freq = frequencyFor(event.venueSlug);
  const crowd = artistDemand[event.artistSlug];
  const total = night.once + night.returning + night.regulars;
  return (
    <div className="space-y-3">
      <DemandReport
        title={event.title}
        note="This night, then the room, then the artist. Counts only."
        kpis={[
          { label: "Tickets", value: String(total) },
          { label: "Came before", value: `${Math.round(((night.returning + night.regulars) / total) * 100)}%` },
        ]}
        bars={[
          { label: "First time here", value: night.once },
          { label: "Been before", value: night.returning },
          { label: "Regulars", value: night.regulars },
        ]}
        trend={night.trend}
        trendLabel="Sales building"
      />
      {freq && venue && (
        <DemandReport
          title={`${venue.name} regulars`}
          note="The room behind this night."
          kpis={[{ label: "Repeat", value: `${Math.round(((freq.returning + freq.regulars) / (freq.once + freq.returning + freq.regulars)) * 100)}%` }, { label: "Regulars", value: String(freq.regulars) }]}
          bars={[
            { label: "Once", value: freq.once },
            { label: "2–3 times", value: freq.returning },
            { label: "4+", value: freq.regulars },
          ]}
        />
      )}
      {crowd && artist && (
        <DemandReport
          title={`${artist.name} crowd`}
          note="Where this artist’s buyers sit."
          kpis={[{ label: "Come back", value: `${crowd.repeat}%` }, { label: "Cities", value: String(crowd.cities.length) }]}
          bars={[...crowd.cities, ...crowd.venues]}
        />
      )}
    </div>
  );
}

function ArtistStack({ slug }: { slug: string }) {
  const artist = artistBy(slug);
  const crowd = artistDemand[slug];
  if (!artist || !crowd) return null;
  const shows = events.filter((event) => event.artistSlug === slug);
  return (
    <div className="space-y-3">
      <DemandReport
        title={artist.name}
        note="Cities, rooms, and each of their nights."
        kpis={[{ label: "Come back", value: `${crowd.repeat}%` }, { label: "Nights", value: String(shows.length) }]}
        bars={[...crowd.cities, ...crowd.venues]}
      />
      {shows.map((event) => {
        const night = eventDemand[event.slug];
        if (!night) return null;
        return (
          <DemandReport
            key={event.slug}
            title={event.title}
            note={event.when}
            kpis={[{ label: "Tickets", value: String(night.once + night.returning + night.regulars) }, { label: "Regulars", value: String(night.regulars) }]}
            bars={[
              { label: "First time", value: night.once },
              { label: "Been before", value: night.returning },
              { label: "Regulars", value: night.regulars },
            ]}
          />
        );
      })}
    </div>
  );
}

function VenueStack({ slug }: { slug: string }) {
  const venue = venueBy(slug);
  const freq = frequencyFor(slug);
  if (!venue || !freq) return null;
  const shows = events.filter((event) => event.venueSlug === slug);
  const people = freq.once + freq.returning + freq.regulars;
  return (
    <div className="space-y-3">
      <DemandReport
        title={venue.name}
        note="The room, then every night in it."
        kpis={[
          { label: "Repeat", value: `${Math.round(((freq.returning + freq.regulars) / people) * 100)}%` },
          { label: "Regulars", value: String(freq.regulars) },
        ]}
        bars={[
          { label: "Once", value: freq.once },
          { label: "2–3 times", value: freq.returning },
          { label: "4+", value: freq.regulars },
        ]}
        trend={freq.nightsTrend}
        trendLabel="Last 6 nights"
      />
      {shows.map((event) => {
        const night = eventDemand[event.slug];
        if (!night) return null;
        return (
          <DemandReport
            key={event.slug}
            title={event.title}
            note={event.when}
            kpis={[{ label: "Tickets", value: String(night.once + night.returning + night.regulars) }, { label: "Regulars", value: String(night.regulars) }]}
            bars={[
              { label: "First time", value: night.once },
              { label: "Been before", value: night.returning },
              { label: "Regulars", value: night.regulars },
            ]}
          />
        );
      })}
    </div>
  );
}

