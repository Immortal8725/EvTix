import { InfiniteList } from "@/components/infinite-list";
import type { Metadata } from "next";
import Link from "next/link";
import { money, when } from "@/lib/api";
import { fetchEvents, type Event } from "@/lib/server";
import {
  LANDINGS,
  WEEKLIES,
  breadcrumbJsonLd,
  faqJsonLd,
  itemListJsonLd,
  jsonLdScript,
  landingEvents,
  landingFor,
  weekendEvents,
  weekendWindow,
  type Landing,
  type Weekly,
} from "@/lib/seo";
import { pageMeta } from "@/lib/page-meta";

async function safeEvents(): Promise<Event[]> {
  try {
    return await fetchEvents();
  } catch {
    return [];
  }
}

function fromPrice(e: Event) {
  if (e.listingType === "external") return "Tickets sold elsewhere";
  const prices = (e.ticketTypes || []).filter((t) => !t.soldOut).map((t) => Number(t.price));
  if (!prices.length) return "";
  const p = Math.min(...prices);
  return p === 0 ? "Free" : `From ${money(p, e.currency || "ZAR")}`;
}

function EventList({ events, empty }: { events: Event[]; empty: string }) {
  if (!events.length) return <p className="card p-5 text-paper/75">{empty}</p>;
  return (
    <ul className="grid gap-4 md:grid-cols-2">
      <InfiniteList as="li">
        {events.map((e) => (
        <li key={e.id} className="card overflow-hidden">
          <Link href={`/events/${e.slug}`} className="block p-5 hover:text-gold">
            <p className="text-sm text-gold">{when(e.startDateTime)}</p>
            <h3 className="mt-1 font-display text-2xl">{e.title}</h3>
            <p className="mt-1 text-sm text-muted">
              {e.venueName}, {e.city}
              {fromPrice(e) ? ` · ${fromPrice(e)}` : ""}
            </p>
          </Link>
        </li>
      ))}
      </InfiniteList>
    </ul>
  );
}

function Ld({ data }: { data: unknown[] }) {
  return (
    <>
      {data.map((d, i) => (
        <script key={i} type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(d) }} />
      ))}
    </>
  );
}

function Faq({ faq }: { faq: { q: string; a: string }[] }) {
  return (
    <section aria-labelledby="faq" className="space-y-3">
      <h2 id="faq" className="font-display text-3xl">Questions</h2>
      {faq.map((f) => (
        <details key={f.q} className="card p-4">
          <summary className="cursor-pointer font-semibold">{f.q}</summary>
          <p className="mt-2 text-paper/75">{f.a}</p>
        </details>
      ))}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(faqJsonLd(faq)) }} />
    </section>
  );
}

function MoreLinks({ current }: { current: string }) {
  return (
    <nav aria-label="More events" className="text-sm">
      <h2 className="font-display text-2xl">More events in South Africa</h2>
      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-2">
        {[...LANDINGS.map((l) => ({ path: l.path, name: l.name })), ...WEEKLIES.map((w) => ({ path: w.path, name: `${w.city} this weekend` }))]
          .filter((l) => l.path !== current)
          .map((l) => (
            <li key={l.path}>
              <Link className="text-gold underline" href={l.path}>
                {l.name}
              </Link>
            </li>
          ))}
        <li>
          <Link className="text-gold underline" href="/">
            All events
          </Link>
        </li>
      </ul>
    </nav>
  );
}

export async function landingMetadata(path: string): Promise<Metadata> {
  const l = landingFor(path) as Landing;
  const events = landingEvents(l, await safeEvents());
  // An empty listing is thin content: noindex until events arrive, links still followed.
  return pageMeta({ title: l.title, description: l.description, path: l.path, index: events.length > 0 });
}

export async function LandingPage({ path }: { path: string }) {
  const l = landingFor(path) as Landing;
  const events = landingEvents(l, await safeEvents());
  return (
    <div className="space-y-10">
      <Ld data={[breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: l.name, path: l.path }]), ...(events.length ? [itemListJsonLd(events)] : [])]} />
      <header>
        <p className="text-xs uppercase tracking-[0.28em] text-gold">South African event tickets</p>
        <h1 className="mt-3 font-display text-5xl">{l.name}</h1>
        <p className="mt-4 max-w-2xl text-paper/75">{l.intro}</p>
      </header>
      <section aria-labelledby="upcoming" className="space-y-4">
        <h2 id="upcoming" className="font-display text-3xl">Upcoming</h2>
        <EventList events={events} empty="No upcoming events listed here yet. Check back soon, or browse all events." />
      </section>
      <Faq faq={l.faq} />
      <MoreLinks current={l.path} />
    </div>
  );
}

function weekendLabel(now = new Date()) {
  const { start, end } = weekendWindow(now);
  const f = new Intl.DateTimeFormat("en-ZA", { day: "numeric", month: "long", timeZone: "Africa/Johannesburg" });
  return `${f.format(start)} – ${f.format(new Date(end.getTime() - 1))}`;
}

export async function weeklyMetadata(path: string): Promise<Metadata> {
  const w = WEEKLIES.find((x) => x.path === path) as Weekly;
  const title = `What's on in ${w.city} this weekend (${weekendLabel()}) | Azantix`;
  const description = `Events in ${w.city} this weekend: parties, church, campus and community events, with tickets on Azantix.`;
  const events = weekendEvents(w, await safeEvents());
  return pageMeta({ title, description, path: w.path, index: events.length > 0 });
}

export async function WeeklyPage({ path }: { path: string }) {
  const w = WEEKLIES.find((x) => x.path === path) as Weekly;
  const events = weekendEvents(w, await safeEvents());
  return (
    <div className="space-y-10">
      <Ld data={[breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: `${w.city} this weekend`, path: w.path }]), ...(events.length ? [itemListJsonLd(events)] : [])]} />
      <header>
        <p className="text-xs uppercase tracking-[0.28em] text-gold">{weekendLabel()}</p>
        <h1 className="mt-3 font-display text-5xl">What&apos;s on in {w.city} this weekend</h1>
        <p className="mt-4 max-w-2xl text-paper/75">
          Every event on Azantix in and around {w.city} from Friday to Sunday. This page updates itself as organisers add events.
        </p>
      </header>
      <EventList events={events} empty={`Nothing listed for ${w.city} this weekend yet.`} />
      <p>
        <Link className="text-gold underline" href={w.landing}>
          All upcoming events in {w.city}
        </Link>
      </p>
      <MoreLinks current={w.path} />
    </div>
  );
}
