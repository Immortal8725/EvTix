"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import {
  CalendarDays,
  ChefHat,
  Flame,
  MapPin,
  Scissors,
  Search,
  Shirt,
  ShoppingBag,
  Sparkles,
  Star,
  Store,
  Ticket,
  UtensilsCrossed,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { browseShops, PREVIEW_SAMPLE_SHOPS, type ShopSummary } from "@/lib/shops";
import type { DiscoveryEvent } from "@/lib/public-discovery";
import {
  BUDGET_MAX_ZAR,
  EMPTY_MARKET_FILTERS,
  GUEST_CAPACITY_OPTIONS,
  MARKET_CATEGORIES,
  eventToListing,
  filterMarketListings,
  marketCategory,
  marketCategoryCounts,
  marketParamsToQuery,
  parseMarketParams,
  resetSmartFilters,
  shopToListing,
  smartFiltersFor,
  type MarketCategorySlug,
  type MarketFilters,
  type MarketIcon,
  type MarketListing,
} from "@/lib/market-categories";

const ICONS: Record<MarketIcon, LucideIcon> = {
  ticket: Ticket,
  utensils: UtensilsCrossed,
  chef: ChefHat,
  scissors: Scissors,
  wrench: Wrench,
  shirt: Shirt,
  store: Store,
};

/** Preview-only sample events, shown only when ?preview=sample is explicitly requested. */
const PREVIEW_SAMPLE_EVENTS: DiscoveryEvent[] = [
  { id: "preview-ev-1", slug: "preview-amapiano-rooftop", title: "Preview sample · Amapiano Rooftop Sessions", startDateTime: "2026-12-26T18:00:00+02:00", city: "Johannesburg", venueName: "Preview venue", category: "nightlife", fromPrice: 150 },
  { id: "preview-ev-2", slug: "preview-gospel-praise", title: "Preview sample · Gospel Praise Night", startDateTime: "2026-12-27T17:00:00+02:00", city: "Pretoria", venueName: "Preview venue", category: "religious", fromPrice: 80 },
  { id: "preview-ev-3", slug: "preview-campus-fest", title: "Preview sample · Campus Summer Fest", startDateTime: "2026-12-31T14:00:00+02:00", city: "Pretoria", venueName: "Preview venue", category: "community", fromPrice: 0 },
];

const PREVIEW_SAMPLE_EXTRA_SHOPS: ShopSummary[] = [
  {
    id: "preview-fashion-1", ownerUserId: "preview-u5", slug: "preview-thrift-lane", name: "Preview sample · Thrift Lane",
    shopType: "PRODUCTS", bio: "Preview sample — Preloved streetwear, vintage jackets and sneakers.", city: "Johannesburg",
    serviceAreas: "Braamfontein", active: true, urgentAvailable: false, ratingAvg: 4.4, ratingCount: 12, minPriceCents: 12000, isPreviewSample: true,
  },
  {
    id: "preview-goods-1", ownerUserId: "preview-u6", slug: "preview-hamper-house", name: "Preview sample · Hamper House",
    shopType: "PRODUCTS", bio: "Preview sample — Gift hampers, pantry spices and campus essentials.", city: "Pretoria",
    serviceAreas: "Hatfield", active: true, urgentAvailable: false, ratingAvg: 4.7, ratingCount: 9, minPriceCents: 25000, isPreviewSample: true,
  },
];

function formatDate(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("en-ZA", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Johannesburg" });
}

function formatRand(v: number): string {
  return "R" + (Number.isInteger(v) ? v.toLocaleString("en-ZA") : v.toFixed(2));
}

export function MarketBrowse({ initialEvents }: { initialEvents: DiscoveryEvent[] }) {
  const searchParams = useSearchParams();
  const isPreview = searchParams.get("preview") === "sample";
  const [filters, setFilters] = useState<MarketFilters>(() => parseMarketParams(new URLSearchParams(searchParams.toString())));
  const [shops, setShops] = useState<ShopSummary[]>(isPreview ? [...PREVIEW_SAMPLE_SHOPS, ...PREVIEW_SAMPLE_EXTRA_SHOPS] : []);
  const [shopsLoading, setShopsLoading] = useState(!isPreview);
  const [shopsError, setShopsError] = useState("");

  useEffect(() => {
    if (isPreview) return;
    let cancelled = false;
    browseShops({})
      .then((res) => {
        if (!cancelled) setShops(res.shops || []);
      })
      .catch((e) => {
        if (!cancelled) setShopsError(e instanceof Error ? e.message : "Could not load shops right now.");
      })
      .finally(() => {
        if (!cancelled) setShopsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isPreview]);

  // Keep the address bar in sync so filtered views can be shared or bookmarked.
  useEffect(() => {
    const qs = marketParamsToQuery(filters, isPreview ? { preview: "sample" } : {});
    const next = "/market" + qs;
    if (window.location.pathname + window.location.search !== next) {
      window.history.replaceState(window.history.state, "", next);
    }
  }, [filters, isPreview]);

  const listings = useMemo<MarketListing[]>(() => {
    const events = isPreview ? PREVIEW_SAMPLE_EVENTS : initialEvents;
    return [
      ...events.map((e) => ({ ...eventToListing(e), isPreviewSample: isPreview || undefined })),
      ...shops.map(shopToListing),
    ];
  }, [initialEvents, shops, isPreview]);

  const results = useMemo(() => filterMarketListings(listings, filters), [listings, filters]);
  const counts = useMemo(() => marketCategoryCounts(listings, filters), [listings, filters]);
  const active = marketCategory(filters.cat);
  const smart = smartFiltersFor(filters.cat);

  const cities = useMemo(() => {
    const set = new Map<string, string>();
    for (const l of listings) {
      const c = l.city.trim();
      if (c && !set.has(c.toLowerCase())) set.set(c.toLowerCase(), c);
    }
    return [...set.values()].sort((a, b) => a.localeCompare(b, "en-ZA"));
  }, [listings]);

  const update = (patch: Partial<MarketFilters>) => setFilters((f) => ({ ...f, ...patch }));
  const selectCat = (cat: MarketCategorySlug | "") =>
    setFilters((f) => ({ ...resetSmartFilters(f), cat, sub: "" }));

  const pill = (on: boolean) =>
    "inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition-colors " +
    (on ? "border-gold bg-gold text-ink" : "border-line bg-[var(--surface)] text-paper hover:border-gold");
  const chip = (on: boolean) =>
    "inline-flex min-h-8 shrink-0 items-center rounded-full border px-3 text-[11px] font-semibold transition-colors " +
    (on ? "border-gold bg-gold/15 text-[var(--gold-text)]" : "border-line bg-[var(--surface)] text-muted hover:border-gold hover:text-paper");
  const toggle = (on: boolean) =>
    "inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-full border px-3 text-xs font-semibold " +
    (on ? "border-gold bg-gold/15 text-[var(--gold-text)]" : "border-line bg-[var(--surface)] text-paper");

  const smartActive =
    filters.when !== "any" || filters.maxPrice != null || filters.addons || filters.guests != null || filters.urgent ||
    filters.houseCall || filters.budget || filters.rated || filters.condition !== "any";

  const previewSuffix = isPreview ? "?preview=sample" : "";

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      {/* Header + unified search */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--gold-text)]">Azantix Market</p>
          <h1 className="font-display text-3xl text-paper sm:text-4xl">Tickets, shops &amp; services</h1>
          <p className="mt-1 text-sm text-muted">
            One place to find event tickets, food, catering and backup, beauty, skills, fashion and local shops across South Africa.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href={"/shops" + previewSuffix} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-line bg-[var(--surface)] px-3.5 text-sm font-semibold text-paper hover:border-gold">
            <Store className="size-4 text-[var(--gold-text)]" aria-hidden="true" />
            Shops directory
          </Link>
          <Link href="/shops/manage" className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-gold px-4 text-sm font-semibold text-ink hover:bg-gold-hover">
            <ShoppingBag className="size-4" aria-hidden="true" />
            Sell on Market
          </Link>
        </div>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row">
        <label className="focus-shell flex min-h-11 flex-1 items-center gap-2 rounded-xl border border-line bg-input px-3.5 text-muted focus-within:ring-2 focus-within:ring-gold">
          <Search className="size-4 shrink-0" aria-hidden="true" />
          <span className="sr-only">Search the Market</span>
          <input
            type="search"
            value={filters.q}
            onChange={(e) => update({ q: e.target.value })}
            placeholder="Search events, kotas, caterers, barbers, merch…"
            className="min-h-11 w-full bg-transparent text-sm text-paper placeholder:text-muted focus:outline-none"
          />
        </label>
        <label className="focus-shell flex min-h-11 items-center gap-2 rounded-xl border border-line bg-input px-3 text-muted focus-within:ring-2 focus-within:ring-gold sm:w-56">
          <MapPin className="size-4 shrink-0" aria-hidden="true" />
          <span className="sr-only">City</span>
          <input
            type="text"
            list="market-cities"
            value={filters.city}
            onChange={(e) => update({ city: e.target.value })}
            placeholder="All cities"
            className="min-h-11 w-full bg-transparent text-sm text-paper placeholder:text-muted focus:outline-none"
          />
          <datalist id="market-cities">
            {cities.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </label>
      </div>

      {isPreview && (
        <div className="rounded-xl border border-gold/40 bg-gold/10 px-3.5 py-2 text-xs font-semibold text-[var(--gold-text)]">
          Preview sample mode — every listing below is sample data for visual review, not a real event or shop.
        </div>
      )}

      {/* Level-1 categories */}
      <div className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none]" role="tablist" aria-label="Market categories">
        <div className="flex w-max items-center gap-2 pb-1">
          <button type="button" role="tab" aria-selected={!filters.cat} onClick={() => selectCat("")} className={pill(!filters.cat)}>
            <Sparkles className="size-3.5" aria-hidden="true" />
            All
            <span className="opacity-70">{counts.all ?? 0}</span>
          </button>
          {MARKET_CATEGORIES.map((c) => {
            const Icon = ICONS[c.icon];
            const on = filters.cat === c.slug;
            return (
              <button key={c.slug} type="button" role="tab" aria-selected={on} onClick={() => selectCat(c.slug)} className={pill(on)}>
                <Icon className="size-3.5" aria-hidden="true" />
                {c.label}
                <span className="opacity-70">{counts[c.slug] ?? 0}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Level-2 subcategories */}
      {active && (
        <div className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none]" aria-label={active.label + " subcategories"}>
          <div className="flex w-max items-center gap-1.5 pb-1">
            <button type="button" aria-pressed={!filters.sub} onClick={() => update({ sub: "" })} className={chip(!filters.sub)}>
              All {active.label}
            </button>
            {active.subcategories.map((s) => (
              <button
                key={s.slug}
                type="button"
                aria-pressed={filters.sub === s.slug}
                onClick={() => update({ sub: filters.sub === s.slug ? "" : s.slug })}
                className={chip(filters.sub === s.slug)}
                title={s.slug === "urgent-backup" ? "Same-day / 3-hour rescue" : undefined}
              >
                {s.slug === "urgent-backup" && <Flame className="mr-1 size-3" aria-hidden="true" />}
                {s.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Category-aware smart filters */}
      {smart.length > 0 && (
        <section aria-label="Smart filters" className="flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-card p-3">
          {smart.includes("when") && (
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Date">
              {([["any", "Any date"], ["weekend", "This weekend"], ["week", "This week"]] as const).map(([v, label]) => (
                <button key={v} type="button" aria-pressed={filters.when === v} onClick={() => update({ when: v })} className={chip(filters.when === v)}>
                  {label}
                </button>
              ))}
            </div>
          )}
          {smart.includes("maxPrice") && (
            <label className="inline-flex min-h-9 items-center gap-2 rounded-full border border-line bg-[var(--surface)] px-3 text-xs font-semibold text-paper">
              Max price (R)
              <input
                type="number"
                min={0}
                inputMode="numeric"
                value={filters.maxPrice ?? ""}
                onChange={(e) => {
                  const n = Number(e.target.value);
                  update({ maxPrice: e.target.value === "" || !Number.isFinite(n) || n < 0 ? null : n });
                }}
                placeholder="Any"
                className="w-16 bg-transparent text-sm text-paper placeholder:text-muted focus:outline-none"
              />
            </label>
          )}
          {smart.includes("addons") && (
            <label className={toggle(filters.addons)}>
              <input type="checkbox" checked={filters.addons} onChange={(e) => update({ addons: e.target.checked })} className="size-4 accent-[var(--gold)]" />
              Customisable add-ons
            </label>
          )}
          {smart.includes("guests") && (
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Guest capacity">
              <span className="text-xs font-semibold text-muted">Guests</span>
              {GUEST_CAPACITY_OPTIONS.map((g) => (
                <button key={g} type="button" aria-pressed={filters.guests === g} onClick={() => update({ guests: filters.guests === g ? null : g })} className={chip(filters.guests === g)}>
                  {g}+
                </button>
              ))}
            </div>
          )}
          {smart.includes("urgent") && (
            <label className={toggle(filters.urgent)}>
              <input type="checkbox" checked={filters.urgent} onChange={(e) => update({ urgent: e.target.checked })} className="size-4 accent-[var(--gold)]" />
              <Flame className="size-3.5" aria-hidden="true" />
              Urgent Backup (same-day / 3h rescue)
            </label>
          )}
          {smart.includes("houseCall") && (
            <label className={toggle(filters.houseCall)}>
              <input type="checkbox" checked={filters.houseCall} onChange={(e) => update({ houseCall: e.target.checked })} className="size-4 accent-[var(--gold)]" />
              House-call / Mobile
            </label>
          )}
          {smart.includes("budget") && (
            <label className={toggle(filters.budget)}>
              <input type="checkbox" checked={filters.budget} onChange={(e) => update({ budget: e.target.checked })} className="size-4 accent-[var(--gold)]" />
              Budget (from R{BUDGET_MAX_ZAR} or less)
            </label>
          )}
          {smart.includes("rated") && (
            <label className={toggle(filters.rated)}>
              <input type="checkbox" checked={filters.rated} onChange={(e) => update({ rated: e.target.checked })} className="size-4 accent-[var(--gold)]" />
              Rated 4★+
            </label>
          )}
          {smart.includes("condition") && (
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Condition">
              {([["any", "Any condition"], ["new", "New"], ["preloved", "Preloved"]] as const).map(([v, label]) => (
                <button key={v} type="button" aria-pressed={filters.condition === v} onClick={() => update({ condition: v })} className={chip(filters.condition === v)}>
                  {label}
                </button>
              ))}
            </div>
          )}
          {smart.includes("nearby") && (
            <span className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-line bg-[var(--surface)] px-3 text-xs font-semibold text-muted">
              <MapPin className="size-3.5" aria-hidden="true" />
              {filters.city ? "Nearby: " + filters.city : "Nearby: pick a city above"}
            </span>
          )}
          {smartActive && (
            <button type="button" onClick={() => setFilters((f) => ({ ...resetSmartFilters(f), sub: f.sub }))} className="ml-auto text-xs font-semibold text-muted underline-offset-2 hover:text-paper hover:underline">
              Clear filters
            </button>
          )}
        </section>
      )}

      <div className="flex items-center justify-between text-xs text-muted" aria-live="polite">
        <span>
          {results.length} {results.length === 1 ? "listing" : "listings"}
          {active ? " in " + active.label : ""}
        </span>
        {shopsLoading && <span>Loading shops…</span>}
      </div>

      {shopsError && (
        <div role="alert" className="rounded-xl border border-danger/40 bg-danger/10 p-3 text-sm text-danger">
          Shops could not be loaded right now: {shopsError}
        </div>
      )}

      {results.length === 0 && !shopsLoading ? (
        <div className="rounded-2xl border border-line bg-card p-8 text-center">
          <Sparkles className="mx-auto size-8 text-[var(--gold-text)]" aria-hidden="true" />
          <h2 className="mt-3 font-display text-xl text-paper">Nothing here yet</h2>
          <p className="mt-1 text-sm text-muted">Try another category, clear a filter, or widen your search.</p>
          <button
            type="button"
            onClick={() => setFilters({ ...EMPTY_MARKET_FILTERS })}
            className="mt-4 inline-flex min-h-10 items-center rounded-xl border border-line bg-[var(--surface)] px-4 text-sm font-semibold text-paper hover:border-gold"
          >
            Show all of Market
          </button>
        </div>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {results.map((l) => {
            const cat = marketCategory(l.category)!;
            const Icon = ICONS[cat.icon];
            const sub = cat.subcategories.find((s) => s.slug === l.subcategory);
            const href = l.isPreviewSample && l.kind === "shop" ? l.href + "?preview=sample" : l.href;
            return (
              <li key={l.id}>
                <Link
                  href={href}
                  className="group flex h-full flex-col overflow-hidden rounded-2xl border border-line bg-card transition-colors hover:border-gold"
                >
                  <div className="relative flex aspect-[4/3] items-center justify-center bg-[var(--surface)]">
                    {l.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={l.imageUrl} alt="" loading="lazy" className="h-full w-full object-cover" />
                    ) : (
                      <Icon className="size-9 text-[var(--gold-text)] opacity-70" aria-hidden="true" />
                    )}
                    <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-gold px-2 py-0.5 text-[10px] font-bold text-ink">
                      <Icon className="size-3" aria-hidden="true" />
                      {l.kind === "event" ? "Tickets" : cat.label}
                    </span>
                    {l.isPreviewSample && (
                      <span className="absolute right-2 top-2 rounded-full border border-line bg-card px-2 py-0.5 text-[10px] font-semibold text-muted">
                        Preview sample
                      </span>
                    )}
                  </div>
                  <div className="flex flex-1 flex-col gap-1 p-3">
                    <h3 className="line-clamp-2 text-sm font-bold text-paper group-hover:text-[var(--gold-text)]">{l.title}</h3>
                    {sub && <p className="text-[11px] font-semibold text-[var(--gold-text)]">{sub.label}</p>}
                    {l.kind === "event" && l.startDateTime && (
                      <p className="inline-flex items-center gap-1 text-[11px] text-muted">
                        <CalendarDays className="size-3 shrink-0" aria-hidden="true" />
                        {formatDate(l.startDateTime)}
                      </p>
                    )}
                    {l.kind === "shop" && l.blurb && <p className="line-clamp-2 text-[11px] text-muted">{l.blurb}</p>}
                    {l.urgent && (
                      <p className="inline-flex w-fit items-center gap-1 rounded-full border border-gold/40 bg-gold/15 px-2 py-0.5 text-[10px] font-semibold text-[var(--gold-text)]">
                        <Flame className="size-3" aria-hidden="true" />
                        Urgent backup ready
                      </p>
                    )}
                    <div className="mt-auto flex items-center justify-between gap-2 pt-1.5 text-[11px] text-muted">
                      <span className="inline-flex min-w-0 items-center gap-1 truncate">
                        <MapPin className="size-3 shrink-0" aria-hidden="true" />
                        <span className="truncate">{l.city || "South Africa"}</span>
                      </span>
                      {l.kind === "shop" && l.ratingCount ? (
                        <span className="inline-flex shrink-0 items-center gap-0.5 font-semibold text-paper">
                          <Star className="size-3 fill-[var(--gold)] text-[var(--gold)]" aria-hidden="true" />
                          {Number(l.ratingAvg || 0).toFixed(1)}
                        </span>
                      ) : null}
                    </div>
                    <p className="text-xs font-bold text-paper">
                      {l.priceZar == null ? (l.kind === "event" ? "See tickets" : "View") : l.priceZar === 0 ? "Free" : l.pricePrefix + formatRand(l.priceZar)}
                    </p>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
