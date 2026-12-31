"use client";

import { InfiniteList } from "@/components/infinite-list";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  CalendarPlus,
  Check,
  ChefHat,
  Church,
  Compass,
  ChevronDown,
  Flame,
  MapPin,
  MessageCircle,
  Scissors,
  Search,
  Shirt,
  Sparkles,
  Store,
  Tag,
  Ticket,
  UtensilsCrossed,
  Wrench,
  X,
  type LucideIcon,
} from "lucide-react";
import { api } from "@/lib/api";
import { browseShops, PREVIEW_SAMPLE_SHOPS, type ShopSummary } from "@/lib/shops";
import { RatingBadge } from "@/components/ratings-reviews";
import { MARKET_SELL_OPTIONS } from "@/lib/listing-modes";
import { readFeedCity, saveFeedCity } from "@/lib/feed-algorithm";
import type { DiscoveryEvent } from "@/lib/public-discovery";
import {
  BUDGET_MAX_ZAR,
  EMPTY_MARKET_FILTERS,
  GUEST_CAPACITY_OPTIONS,
  eventToListing,
  filterMarketListings,
  marketCategory,
  marketParamsToQuery,
  parseMarketParams,
  resaleToListing,
  resetSmartFilters,
  shopToListing,
  smartFiltersFor,
  type MarketFilters,
  type MarketIcon,
  type MarketListing,
  type MarketResaleSource,
} from "@/lib/market-categories";
import { SectorPills, SectorTag } from "@/components/sector-pills";
import { VerifiedBadge } from "@/components/verified-badge";
import {
  SECTOR_CREATE_OPTIONS,
  parseSectorParams,
  placeEvent,
  placeShop,
  sectorBySlug,
  sectorCta,
  sectorPillLabel,
  type SectorPlacement,
  type SectorSlug,
} from "@/lib/sectors";
import {
  ALL_SA_LABEL,
  MARKET_CITY_OPTIONS,
  isNearbyListing,
  marketCaption,
  messageSellerHref,
} from "@/lib/market-grid";

const ICONS: Record<MarketIcon, LucideIcon> = {
  ticket: Ticket,
  utensils: UtensilsCrossed,
  chef: ChefHat,
  scissors: Scissors,
  wrench: Wrench,
  shirt: Shirt,
  store: Store,
  church: Church,
  compass: Compass,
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

type QuickFilter = "free" | "under200" | "resale" | null;

const SELL_ICONS = { service: Scissors, shop: Store, event: CalendarPlus, resale: Tag } as const;
const SECTOR_ICONS = { calendar: CalendarPlus, utensils: UtensilsCrossed, scissors: Scissors, store: Store, church: Church } as const;

export function MarketBrowse({ initialEvents }: { initialEvents: DiscoveryEvent[] }) {
  const searchParams = useSearchParams();
  const isPreview = searchParams.get("preview") === "sample";
  const [filters, setFilters] = useState<MarketFilters>(() => parseMarketParams(new URLSearchParams(searchParams.toString())));
  const [shops, setShops] = useState<ShopSummary[]>(isPreview ? [...PREVIEW_SAMPLE_SHOPS, ...PREVIEW_SAMPLE_EXTRA_SHOPS] : []);
  const [shopsLoading, setShopsLoading] = useState(!isPreview);
  const [shopsError, setShopsError] = useState("");
  const [resale, setResale] = useState<MarketResaleSource[]>([]);
  const [tab, setTab] = useState<"explore" | "local">("explore");
  const [savedCity, setSavedCity] = useState("");
  const [searchOpen, setSearchOpen] = useState(() => !!parseMarketParams(new URLSearchParams(searchParams.toString())).q);
  const [cityOpen, setCityOpen] = useState(false);
  const [sellOpen, setSellOpen] = useState(false);
  const [quick, setQuick] = useState<QuickFilter>(null);
  // 5-sector browsing. An older ?cat= link maps onto its sector; the old category filter still applies.
  const [sectorSel, setSectorSel] = useState<{ sector: SectorSlug | ""; subCategory: string }>(() =>
    parseSectorParams(new URLSearchParams(searchParams.toString())),
  );
  // Older ?cat= links keep their exact old results: the sector filter only applies when ?sector= is explicit.
  const [legacyCatOnly, setLegacyCatOnly] = useState(
    () => !searchParams.get("sector") && !!parseMarketParams(new URLSearchParams(searchParams.toString())).cat,
  );
  const [preview, setPreview] = useState<MarketListing | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setSavedCity(readFeedCity());
  }, []);

  useEffect(() => {
    if (searchOpen) searchRef.current?.focus();
  }, [searchOpen]);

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
    // Fan resale tickets join the Tickets category; /resale itself stays exactly as it is.
    api<{ listings: MarketResaleSource[] }>("/api/v1/resale")
      .then((res) => {
        if (!cancelled) setResale((res.listings || []).filter((r) => !r.status || r.status === "listed"));
      })
      .catch(() => {
        if (!cancelled) setResale([]);
      });
    return () => {
      cancelled = true;
    };
  }, [isPreview]);

  // Keep the address bar in sync so filtered views can be shared or bookmarked.
  useEffect(() => {
    let qs = marketParamsToQuery(filters, isPreview ? { preview: "sample" } : {});
    if (sectorSel.sector) {
      qs += (qs ? "&" : "?") + "sector=" + sectorSel.sector + (sectorSel.subCategory ? "&subCategory=" + sectorSel.subCategory : "");
    }
    const next = "/market" + qs;
    if (window.location.pathname + window.location.search !== next) {
      window.history.replaceState(window.history.state, "", next);
    }
  }, [filters, isPreview, sectorSel]);

  // Close sheets with Escape.
  useEffect(() => {
    if (!sellOpen && !preview && !cityOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setSellOpen(false);
      setPreview(null);
      setCityOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [sellOpen, preview, cityOpen]);

  const listings = useMemo<MarketListing[]>(() => {
    const events = isPreview ? PREVIEW_SAMPLE_EVENTS : initialEvents;
    return [
      ...events.map((e) => ({ ...eventToListing(e), isPreviewSample: isPreview || undefined })),
      ...resale.map(resaleToListing),
      ...shops.map(shopToListing),
    ];
  }, [initialEvents, shops, resale, isPreview]);

  // "Local" narrows to the user's selected city, falling back to the city saved on Home.
  const localCity = filters.city.trim() || savedCity.trim();
  const effective = useMemo<MarketFilters>(
    () => (tab === "local" && !filters.city.trim() && localCity ? { ...filters, city: localCity } : filters),
    [filters, tab, localCity],
  );

  // Sector + sub-category for every listing (stored owner choice wins, otherwise mapped from the old categories).
  const placements = useMemo(() => {
    const shopById = new Map(shops.map((s) => ["shop-" + s.id, s as ShopSummary & { sector?: string | null; subCategory?: string | null }]));
    const m = new Map<string, SectorPlacement>();
    for (const l of listings) {
      if (l.kind === "shop") {
        const s = shopById.get(l.id);
        m.set(l.id, placeShop({
          category: l.category,
          subcategory: l.subcategory,
          shopType: s?.shopType,
          name: l.title,
          bio: l.blurb,
          searchText: l.searchText,
          storedSector: s?.sector,
          storedSubCategory: s?.subCategory,
        }));
      } else {
        m.set(l.id, placeEvent({ category: l.category, subcategory: l.subcategory, title: l.title, searchText: l.searchText }));
      }
    }
    return m;
  }, [listings, shops]);

  const results = useMemo(() => {
    let out = filterMarketListings(listings, effective);
    if (sectorSel.sector && !legacyCatOnly) {
      out = out.filter((l) => {
        const p = placements.get(l.id);
        if (!p || p.sector !== sectorSel.sector) return false;
        return !sectorSel.subCategory || p.subCategory === sectorSel.subCategory;
      });
    }
    if (quick === "free") out = out.filter((l) => l.priceZar === 0);
    if (quick === "under200") out = out.filter((l) => l.priceZar != null && l.priceZar > 0 && l.priceZar <= 200);
    if (quick === "resale") out = out.filter((l) => l.kind === "resale");
    // Price-first scanning: listings with a known rand price (or Free) come before listings whose
    // price is only shown on the organiser's own ticket site. Order within each group is kept.
    const priced = (l: MarketListing) => (l.priceZar != null && Number.isFinite(l.priceZar) ? 0 : 1);
    return out
      .map((l, i) => ({ l, i }))
      .sort((a, b) => priced(a.l) - priced(b.l) || a.i - b.i)
      .map((x) => x.l);
  }, [listings, effective, quick, sectorSel, placements, legacyCatOnly]);

  const active = marketCategory(filters.cat);
  const smart = smartFiltersFor(filters.cat);
  // Nearby badges compare against the chosen city, or the city saved on Home when browsing all of SA.
  const nearbyCity = (tab === "local" ? localCity : filters.city.trim()) || savedCity.trim();

  const cities = useMemo(() => {
    const set = new Map<string, string>();
    for (const c of MARKET_CITY_OPTIONS) set.set(c.toLowerCase(), c);
    for (const l of listings) {
      const c = l.city.trim();
      if (c && !set.has(c.toLowerCase())) set.set(c.toLowerCase(), c);
    }
    return [...set.values()];
  }, [listings]);

  const update = (patch: Partial<MarketFilters>) => setFilters((f) => ({ ...f, ...patch }));
  const pickCity = (city: string) => {
    update({ city });
    if (city) saveFeedCity(city);
    setCityOpen(false);
  };

  const chip = (on: boolean) =>
    "inline-flex min-h-8 shrink-0 items-center rounded-full border px-3 text-[11px] font-semibold transition-colors " +
    (on ? "border-gold bg-gold/15 text-[var(--gold-text)]" : "border-line bg-[var(--surface)] text-muted hover:border-gold hover:text-paper");
  const toggle = (on: boolean) =>
    "inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-full border px-3 text-xs font-semibold " +
    (on ? "border-gold bg-gold/15 text-[var(--gold-text)]" : "border-line bg-[var(--surface)] text-paper");

  const smartActive =
    filters.when !== "any" || filters.maxPrice != null || filters.addons || filters.guests != null || filters.urgent ||
    filters.houseCall || filters.budget || filters.rated || filters.condition !== "any";

  const cityLabel = filters.city.trim() || (tab === "local" && localCity) || ALL_SA_LABEL;
  const tabBtn = (on: boolean) =>
    "inline-flex min-h-9 items-center rounded-full px-3.5 text-sm font-semibold transition-colors " +
    (on ? "bg-gold/15 text-[var(--gold-text)]" : "text-muted hover:bg-input hover:text-paper");

  const previewSuffix = isPreview ? "?preview=sample" : "";
  const listingHref = (l: MarketListing) => (l.isPreviewSample && l.kind === "shop" ? l.href + "?preview=sample" : l.href);

  return (
    <div className="-mx-4 -mt-6 mx-auto max-w-5xl md:mx-auto" data-testid="market-grid-page">
      {/* Market header: bold title. On phones, Search lives in the app's top bar, so there is no second
          magnifying glass here; the Market search button stays on desktop, where the top bar hides its Search. */}
      <div className="flex items-center justify-between gap-3 px-4 pb-1 pt-3">
        <h1 className="text-[26px] font-extrabold leading-tight tracking-tight text-paper">Market</h1>
        <button
          type="button"
          aria-label={searchOpen ? "Close Market search" : "Search the Market"}
          aria-expanded={searchOpen}
          aria-controls="market-search"
          onClick={() => {
            if (searchOpen) update({ q: "" });
            setSearchOpen((v) => !v);
          }}
          className="hidden size-10 items-center justify-center rounded-full bg-[var(--surface)] text-paper hover:text-gold md:inline-flex"
        >
          {searchOpen ? <X className="size-5" aria-hidden="true" /> : <Search className="size-5" aria-hidden="true" />}
        </button>
      </div>

      {(searchOpen || !!filters.q) && (
        <div id="market-search" data-chrome-lock={searchOpen ? "" : undefined} className="px-4 pb-1 pt-1">
          <label className="focus-shell flex min-h-11 items-center gap-2 rounded-full border border-line bg-input px-4 text-muted focus-within:ring-2 focus-within:ring-gold">
            <Search className="size-4 shrink-0" aria-hidden="true" />
            <span className="sr-only">Search the Market</span>
            <input
              ref={searchRef}
              type="search"
              value={filters.q}
              onChange={(e) => update({ q: e.target.value })}
              placeholder="Search tickets, kotas, caterers, barbers, merch…"
              className="min-h-11 w-full bg-transparent text-sm text-paper placeholder:text-muted focus:outline-none"
            />
            <button
              type="button"
              aria-label="Clear Market search"
              onClick={() => {
                update({ q: "" });
                setSearchOpen(false);
              }}
              className="inline-flex size-8 shrink-0 items-center justify-center rounded-full text-muted hover:text-paper md:hidden"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </label>
        </div>
      )}

      {/* Sell / Explore / Local + city pin */}
      <div className="flex items-center gap-1 px-3 pt-1">
        <button type="button" onClick={() => setSellOpen(true)} className={tabBtn(false)} aria-haspopup="dialog">
          Sell
        </button>
        <button type="button" aria-pressed={tab === "explore"} onClick={() => setTab("explore")} className={tabBtn(tab === "explore")}>
          Explore
        </button>
        <button
          type="button"
          aria-pressed={tab === "local"}
          onClick={() => {
            setTab("local");
            if (!filters.city.trim() && !savedCity.trim()) setCityOpen(true);
          }}
          className={tabBtn(tab === "local")}
        >
          Local
        </button>
        <div className="relative ml-auto">
          <button
            type="button"
            aria-haspopup="listbox"
            aria-expanded={cityOpen}
            aria-label={"City: " + cityLabel}
            onClick={() => setCityOpen((v) => !v)}
            className="inline-flex min-h-9 max-w-[9.5rem] items-center gap-1 rounded-full px-2.5 text-sm font-semibold text-paper hover:bg-input"
          >
            <MapPin className="size-4 shrink-0 text-[var(--gold-text)]" aria-hidden="true" />
            <span className="truncate">{cityLabel}</span>
            <ChevronDown className="size-3.5 shrink-0 text-muted" aria-hidden="true" />
          </button>
          {cityOpen && (
            <>
              <button type="button" aria-label="Close city list" className="fixed inset-0 z-40 cursor-default" onClick={() => setCityOpen(false)} />
              <ul role="listbox" aria-label="Choose a city" className="absolute right-0 z-50 mt-1 max-h-72 w-48 overflow-y-auto rounded-2xl border border-line bg-card p-1.5 shadow-xl">
                {["", ...cities].map((c) => {
                  const on = (filters.city.trim() || "").toLowerCase() === c.toLowerCase();
                  return (
                    <li key={c || "all"}>
                      <button
                        type="button"
                        role="option"
                        aria-selected={on}
                        onClick={() => pickCity(c)}
                        className={"flex min-h-10 w-full items-center justify-between rounded-xl px-3 text-left text-sm " + (on ? "bg-input font-semibold text-[var(--gold-text)]" : "text-paper hover:bg-input")}
                      >
                        {c || ALL_SA_LABEL}
                        {on && <Check className="size-4" aria-hidden="true" />}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </div>
      </div>

      {isPreview && (
        <div className="mx-4 mt-2 rounded-xl border border-gold/40 bg-gold/10 px-3.5 py-2 text-xs font-semibold text-[var(--gold-text)]">
          Preview sample mode — every listing below is sample data for visual review, not a real event or shop.
        </div>
      )}

      {/* 5 sectors + sub-categories (two clean rows, horizontal scroll on phones) */}
      <div className="mt-2 px-4">
        <SectorPills
          sector={sectorSel.sector}
          subCategory={legacyCatOnly ? "" : sectorSel.subCategory}
          onSector={(next) => {
            setQuick(null);
            setLegacyCatOnly(false);
            setSectorSel({ sector: next, subCategory: "" });
            setFilters((f) => ({ ...resetSmartFilters(f), cat: "", sub: "" }));
          }}
          onSubCategory={(sub) => {
            setLegacyCatOnly(false);
            setSectorSel((v) => ({ ...v, subCategory: sub }));
          }}
        />
      </div>

      {/* Quick chips + subcategories when a category is active */}
      <div className="mt-2 overflow-x-auto px-4 [scrollbar-width:none]" aria-label="Quick filters">
        <div className="flex w-max items-center gap-1.5 pb-1">
          <button type="button" aria-pressed={quick === "free"} onClick={() => setQuick(quick === "free" ? null : "free")} className={chip(quick === "free")}>
            Free
          </button>
          <button type="button" aria-pressed={quick === "under200"} onClick={() => setQuick(quick === "under200" ? null : "under200")} className={chip(quick === "under200")}>
            Under R200
          </button>
          {(filters.cat === "tickets" || filters.cat === "") && (
            <button type="button" aria-pressed={quick === "resale"} onClick={() => setQuick(quick === "resale" ? null : "resale")} className={chip(quick === "resale")}>
              Resale
            </button>
          )}
          {quick === "resale" && (
            <Link href="/resale" className="inline-flex min-h-8 shrink-0 items-center rounded-full px-2 text-[11px] font-semibold text-[var(--gold-text)] underline-offset-2 hover:underline">
              Open resale page
            </Link>
          )}
        </div>
      </div>

      {/* Category-aware smart filters */}
      {smart.length > 0 && (
        <section aria-label="Smart filters" className="mx-4 mt-2 flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-card p-3">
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
            <label className="focus-shell inline-flex min-h-9 items-center gap-2 rounded-full border border-line bg-[var(--surface)] px-3 text-xs font-semibold text-paper focus-within:ring-2 focus-within:ring-gold">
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
          {smartActive && (
            <button type="button" onClick={() => setFilters((f) => ({ ...resetSmartFilters(f), sub: f.sub }))} className="ml-auto text-xs font-semibold text-muted underline-offset-2 hover:text-paper hover:underline">
              Clear filters
            </button>
          )}
        </section>
      )}

      {/* Section heading */}
      <div className="flex items-end justify-between gap-3 px-4 pb-2 pt-4" aria-live="polite">
        <div className="min-w-0">
          <h2 className="text-lg font-bold text-paper">
            {sectorSel.sector ? sectorBySlug(sectorSel.sector)?.label : active ? active.label : tab === "local" ? "Near you" : "New for you"}
          </h2>
          <p className="truncate text-sm text-muted">
            {results.length} {results.length === 1 ? "listing" : "listings"}
            {nearbyCity ? " · near " + nearbyCity : " · Browse top picks near you."}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2 text-xs text-muted">
          {shopsLoading && <span>Loading…</span>}
          <Link href={"/shops" + previewSuffix} className="font-semibold text-[var(--gold-text)] hover:underline">
            Shops
          </Link>
        </div>
      </div>

      {shopsError && (
        <div role="alert" className="mx-4 mb-2 rounded-xl border border-danger/40 bg-danger/10 p-3 text-sm text-danger">
          Shops could not be loaded right now: {shopsError}
        </div>
      )}

      {tab === "local" && !localCity && (
        <div className="mx-4 mb-3 flex items-center justify-between gap-3 rounded-2xl border border-line bg-card p-3 text-sm text-muted">
          <span>Pick your city to see local listings.</span>
          <button type="button" onClick={() => setCityOpen(true)} className="inline-flex min-h-9 items-center rounded-full bg-action px-3 text-xs font-semibold text-action-fg">
            Choose city
          </button>
        </div>
      )}

      {results.length === 0 && !shopsLoading ? (
        <div className="mx-4 rounded-2xl border border-line bg-card p-8 text-center">
          <Sparkles className="mx-auto size-8 text-[var(--gold-text)]" aria-hidden="true" />
          <h2 className="mt-3 text-xl font-bold text-paper">Nothing here yet</h2>
          <p className="mt-1 text-sm text-muted">Try another category, clear a filter, or widen your search.</p>
          <button
            type="button"
            onClick={() => {
              setQuick(null);
              setTab("explore");
              setFilters({ ...EMPTY_MARKET_FILTERS });
            }}
            className="mt-4 inline-flex min-h-10 items-center rounded-xl border border-line bg-[var(--surface)] px-4 text-sm font-semibold text-paper hover:border-gold"
          >
            Show all of Market
          </button>
        </div>
      ) : (
        <ul className="grid grid-cols-2 gap-x-2.5 gap-y-4 px-4 sm:grid-cols-3 lg:grid-cols-4" data-testid="market-grid">
          <InfiniteList as="li" loop={!filters.q.trim()} resetKey={JSON.stringify([filters, sectorSel, tab, quick])} pageSize={24}>
            {results.map((l) => {
            const cat = marketCategory(l.category)!;
            const Icon = ICONS[cat.icon];
            const cap = marketCaption(l);
            const nearby = isNearbyListing(l.city, nearbyCity);
            const canMessage = l.kind === "shop" && !!l.sellerHandle && !l.isPreviewSample;
            return (
              <li key={l.id} className="min-w-0">
                <div className="relative">
                  <Link href={listingHref(l)} className="group block overflow-hidden rounded-xl bg-[var(--surface)]" aria-label={cap.price + " · " + cap.title}>
                    <div className="relative flex aspect-square items-center justify-center">
                      {l.imageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={l.imageUrl} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]" />
                      ) : (
                        <Icon className="size-10 text-[var(--gold-text)] opacity-70" aria-hidden="true" />
                      )}
                      {nearby ? (
                        <span className="absolute left-2 top-2 rounded-md bg-page/85 px-2 py-0.5 text-[11px] font-semibold text-paper shadow-sm backdrop-blur">Nearby</span>
                      ) : l.kind === "resale" ? (
                        <span className="absolute left-2 top-2 rounded-md bg-page/85 px-2 py-0.5 text-[11px] font-semibold text-paper shadow-sm backdrop-blur">Resale</span>
                      ) : null}
                    </div>
                  </Link>
                  {canMessage && (
                    <button
                      type="button"
                      aria-label={"Message seller about " + l.title}
                      onClick={() => setPreview(l)}
                      className="absolute bottom-2 right-2 inline-flex size-8 items-center justify-center rounded-full bg-page/85 text-paper shadow-sm backdrop-blur hover:text-gold"
                    >
                      <MessageCircle className="size-4" aria-hidden="true" />
                    </button>
                  )}
                </div>
                <Link href={listingHref(l)} className="mt-1.5 block min-w-0">
                  {placements.get(l.id) && (
                    <span className="mb-1 flex">
                      <SectorTag text={sectorPillLabel(placements.get(l.id)!)} />
                    </span>
                  )}
                  <p className="truncate text-[15px] leading-snug text-paper">
                    <span className="font-bold">{cap.price}</span>
                    <span className="text-muted"> · </span>
                    <span>{cap.title}</span>
                  </p>
                  <p className="truncate text-xs text-muted">
                    {l.city || "South Africa"}
                    {l.kind === "shop" && l.sellerName ? " · " + l.sellerName : l.kind === "resale" ? " · Fan resale" : ""}
                  </p>
                  {l.kind !== "resale" && (l.ratingCount ?? 0) > 0 && (
                    <span className="mt-1 flex">
                      <RatingBadge average={l.ratingAvg} count={l.ratingCount} />
                    </span>
                  )}
                  {l.kind === "shop" && l.isVerified === true && (
                    <span className="mt-1 flex">
                      <VerifiedBadge verified />
                    </span>
                  )}
                  {placements.get(l.id) && (
                    <span className="mt-1.5 inline-flex min-h-7 items-center rounded-full bg-[#059669] px-2.5 text-[11px] font-semibold text-[#121212]">
                      {sectorCta(placements.get(l.id)!.sector, l.kind)}
                    </span>
                  )}
                </Link>
              </li>
            );
          })}
          </InfiniteList>
        </ul>
      )}

      {/* Quick preview with one-tap Message Seller */}
      {preview && (
        <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label={"Preview " + preview.title}>
          <button type="button" aria-label="Close preview" className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setPreview(null)} />
          <div className="relative w-full max-w-md rounded-t-3xl border border-line bg-card p-4 pb-[max(1rem,env(safe-area-inset-bottom))] text-paper shadow-2xl sm:rounded-3xl">
            <div className="flex gap-3">
              <div className="flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[var(--surface)]">
                {preview.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={preview.imageUrl} alt="" className="h-full w-full object-cover" />
                ) : (
                  <Store className="size-7 text-[var(--gold-text)]" aria-hidden="true" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-base text-paper">
                  <span className="font-bold">{marketCaption(preview).price}</span> · {preview.title}
                </p>
                <p className="truncate text-xs text-muted">
                  {[preview.city || "South Africa", preview.sellerName].filter(Boolean).join(" · ")}
                </p>
                {preview.blurb && <p className="mt-1 line-clamp-2 text-xs text-muted">{preview.blurb}</p>}
              </div>
              <button type="button" aria-label="Close preview" onClick={() => setPreview(null)} className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-[var(--surface)]">
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <Link
                href={messageSellerHref(preview.sellerHandle, preview.title)}
                className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-action text-sm font-semibold text-action-fg hover:bg-action-hover"
              >
                <MessageCircle className="size-4" aria-hidden="true" />
                Message Seller
              </Link>
              <Link href={listingHref(preview)} className="inline-flex min-h-11 items-center justify-center rounded-xl border border-line bg-[var(--surface)] text-sm font-semibold text-paper hover:border-gold">
                View listing
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* Sell quick-action sheet */}
      {sellOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label="Sell on Azantix Market">
          <button type="button" aria-label="Close sell options" className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setSellOpen(false)} />
          <div className="relative w-full max-w-md rounded-t-3xl border border-line bg-card p-4 pb-[max(1rem,env(safe-area-inset-bottom))] text-paper shadow-2xl sm:rounded-3xl">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-lg font-bold">What would you like to list?</h2>
              <button type="button" aria-label="Close sell options" onClick={() => setSellOpen(false)} className="inline-flex size-9 items-center justify-center rounded-full bg-[var(--surface)]">
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>
            <div className="space-y-2" data-testid="sector-create-options">
              <p className="text-xs text-muted">Pick what you want to list. You only see the fields that fit.</p>
              {SECTOR_CREATE_OPTIONS.map(({ href, label, hint, icon }) => {
                const Icon = SECTOR_ICONS[icon];
                return (
                  <Link key={href} href={href} onClick={() => setSellOpen(false)} className="flex items-center gap-3 rounded-2xl border border-line bg-[var(--surface)] p-3 hover:border-gold">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-gold/15 text-[var(--gold-text)]">
                      <Icon className="size-5" aria-hidden="true" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold">{label}</span>
                      <span className="block text-xs text-muted">{hint}</span>
                    </span>
                  </Link>
                );
              })}
              <details className="group pt-1 [&:not([open])>div]:hidden">
                <summary className="cursor-pointer list-none text-center text-xs font-semibold text-muted hover:text-paper [&::-webkit-details-marker]:hidden">
                  More ways to list
                </summary>
                <div className="mt-2 space-y-2">
              {MARKET_SELL_OPTIONS.map((o) => ({ ...o, icon: SELL_ICONS[o.icon] })).map(({ href, label, hint, icon: Icon }) => (
                <Link key={href} href={href} onClick={() => setSellOpen(false)} className="flex items-center gap-3 rounded-2xl border border-line bg-[var(--surface)] p-3 hover:border-gold">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-gold/15 text-[var(--gold-text)]">
                    <Icon className="size-5" aria-hidden="true" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold">{label}</span>
                    <span className="block text-xs text-muted">{hint}</span>
                  </span>
                </Link>
              ))}
                </div>
              </details>
              <Link href="/resale" onClick={() => setSellOpen(false)} className="block pt-1 text-center text-xs font-semibold text-[var(--gold-text)] hover:underline">
                Browse fan resale tickets
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
