import { InfiniteList } from "@/components/infinite-list";
import type { Metadata } from "next";
import Link from "next/link";
import { Banner } from "@/components/banner";
import { money, when } from "@/lib/api";
import { pageMeta } from "@/lib/page-meta";
import { isRecurring, repeatBadge } from "@/lib/recurring";
import { breadcrumbJsonLd, itemListJsonLd, jsonLdScript } from "@/lib/seo";
import { fetchEvents, type Event } from "@/lib/server";

export const revalidate = 60;

const CITIES = [
  { name: "Pretoria", path: "/events/pretoria" },
  { name: "Johannesburg", path: "/events/johannesburg" },
  { name: "Cape Town", path: "/events/cape-town" },
  { name: "Durban", path: "/events/durban" },
];

type Params = Record<string, string | string[] | undefined>;

function one(v: string | string[] | undefined): string {
  return (typeof v === "string" ? v : "").trim().slice(0, 80);
}

function categoryKey(value?: string | null) {
  return (value ?? "").trim().toLowerCase().replace(/[_-]+/g, " ");
}

function categoryLabel(value: string) {
  return value.replace(/\b\w/g, (c) => c.toUpperCase());
}

async function safeEvents(): Promise<Event[]> {
  try {
    return await fetchEvents();
  } catch {
    return [];
  }
}

export async function generateMetadata({ searchParams }: { searchParams: Promise<Params> }): Promise<Metadata> {
  const raw = await searchParams;
  const filtered = !!(one(raw.city) || one(raw.cat));
  return pageMeta({
    title: "Events in South Africa: upcoming gigs, church and campus events | Azantix",
    description:
      "Browse upcoming events across South Africa on Azantix: Pretoria, Johannesburg, Cape Town and Durban. Filter by city or category and get tickets that scan at the gate.",
    path: "/events",
    // Filtered views point search engines at the main /events listing.
    index: !filtered,
  });
}

function priceLabel(e: Event) {
  if (e.listingType === "external") return "Tickets sold elsewhere";
  if (e.listingType === "drop_in") return "Free · drop in";
  const prices = (e.ticketTypes || []).filter((t) => !t.soldOut).map((t) => Number(t.price)).filter((n) => Number.isFinite(n));
  if (!prices.length) return e.soldOut ? "Sold out" : "";
  const p = Math.min(...prices);
  return p === 0 ? "Free" : `From ${money(p, e.currency || "ZAR")}`;
}

function href(city: string, cat: string) {
  const q = new URLSearchParams();
  if (city) q.set("city", city);
  if (cat) q.set("cat", cat);
  const s = q.toString();
  return s ? `/events?${s}` : "/events";
}

const pill = (active: boolean) =>
  "inline-flex min-h-9 shrink-0 items-center rounded-full border px-3.5 text-sm font-semibold transition-colors " +
  (active ? "border-gold bg-gold text-ink" : "border-line bg-card text-paper hover:border-gold");

export default async function EventsIndexPage({ searchParams }: { searchParams: Promise<Params> }) {
  const raw = await searchParams;
  const cityParam = one(raw.city);
  const catParam = categoryKey(one(raw.cat));
  const all = (await safeEvents()).slice().sort((a, b) => a.startDateTime.localeCompare(b.startDateTime));

  const city = CITIES.find((c) => c.name.toLowerCase() === cityParam.toLowerCase())?.name ?? "";
  const categories = Array.from(new Set(all.map((e) => categoryKey(e.category)).filter(Boolean))).sort();
  const cat = categories.includes(catParam) ? catParam : "";

  const events = all.filter(
    (e) => (!city || (e.city || "").toLowerCase().includes(city.toLowerCase())) && (!cat || categoryKey(e.category) === cat),
  );

  const ld = [
    breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: "Events", path: "/events" }]),
    ...(events.length ? [itemListJsonLd(events)] : []),
  ];

  return (
    <div className="space-y-6" data-testid="events-index">
      {ld.map((d, i) => (
        <script key={i} type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(d) }} />
      ))}
      <header>
        <p className="text-xs uppercase tracking-[0.28em] text-gold">South African events</p>
        <h1 className="mt-2 font-display text-4xl text-paper md:text-5xl">Upcoming events in South Africa</h1>
        <p className="mt-3 max-w-2xl text-muted">
          Gigs, church services, campus events and activities across the country. Pick a city or category to narrow it down.
        </p>
      </header>

      <nav aria-label="Events by city" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
        <Link href={href("", cat)} aria-current={!city ? "page" : undefined} className={pill(!city)}>
          All SA
        </Link>
        {CITIES.map((c) => (
          <Link key={c.path} href={href(c.name, cat)} aria-current={city === c.name ? "page" : undefined} className={pill(city === c.name)}>
            {c.name}
          </Link>
        ))}
      </nav>

      {categories.length > 0 && (
        <nav aria-label="Events by category" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
          <Link href={href(city, "")} aria-current={!cat ? "page" : undefined} className={pill(!cat)}>
            All categories
          </Link>
          {categories.map((c) => (
            <Link key={c} href={href(city, c)} aria-current={cat === c ? "page" : undefined} className={pill(cat === c)}>
              {categoryLabel(c)}
            </Link>
          ))}
        </nav>
      )}

      <section aria-labelledby="events-list" className="space-y-3">
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="events-list" className="font-display text-2xl text-paper">
            {city ? `Upcoming in ${city}` : "Upcoming"}
            {cat ? ` · ${categoryLabel(cat)}` : ""}
          </h2>
          <p className="text-sm text-muted" role="status">
            {events.length} {events.length === 1 ? "event" : "events"}
          </p>
        </div>
        {events.length === 0 ? (
          <p className="rounded-2xl border border-line bg-card p-5 text-muted">
            No upcoming events match this filter yet.{" "}
            <Link href="/events" className="text-gold underline">
              See all events
            </Link>
          </p>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <InfiniteList as="li" resetKey={city + "|" + cat} pageSize={24}>
              {events.map((e) => (
              <li key={e.id} className="overflow-hidden rounded-2xl border border-line bg-card">
                <Link href={`/events/${e.slug}`} className="block hover:border-gold">
                  <div className="relative h-40 bg-card">
                    <Banner src={e.bannerImageUrl} title={e.title} className="h-full" />
                    {isRecurring(e) && (
                      <span className="absolute left-3 top-3 rounded-full border border-gold/60 bg-[#121212]/80 px-2 py-0.5 text-[11px] font-semibold text-[#c5a880]">
                        {repeatBadge(e)}
                      </span>
                    )}
                  </div>
                  <div className="space-y-1 p-4">
                    <p className="text-xs font-semibold text-gold">{when(e.startDateTime)}</p>
                    <h3 className="font-display text-xl leading-tight text-paper">{e.title}</h3>
                    <p className="text-sm text-muted">{[e.venueName, e.city].filter(Boolean).join(" · ")}</p>
                    {priceLabel(e) && <p className="pt-1 text-sm font-semibold text-[var(--action-text)]">{priceLabel(e)}</p>}
                  </div>
                </Link>
              </li>
            ))}
            </InfiniteList>
          </ul>
        )}
      </section>

      <nav aria-label="City event guides" className="text-sm">
        <h2 className="font-display text-2xl text-paper">City guides</h2>
        <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-2">
          {CITIES.map((c) => (
            <li key={c.path}>
              <Link className="text-gold underline" href={c.path}>
                Events in {c.name}
              </Link>
            </li>
          ))}
          <li>
            <Link className="text-gold underline" href="/explore">
              Explore
            </Link>
          </li>
        </ul>
      </nav>
    </div>
  );
}
