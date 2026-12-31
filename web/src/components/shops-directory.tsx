"use client";

import { InfiniteList } from "@/components/infinite-list";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Clock,
  Flame,
  MapPin,
  Search,
  Sparkles,
  Star,
  Store,
  Users,
  UtensilsCrossed,
  Scissors,
  Package,
  MessageSquare,
  Bookmark,
} from "lucide-react";
import { getToken } from "@/lib/api";
import { ShopSaveButton } from "@/components/shop-save-button";
import {
  applySaveResult,
  browseShops,
  fetchSavedShops,
  formatZar,
  matchesUrgentCatering,
  PREVIEW_SAMPLE_SHOPS,
  shopTypeLabel,
  urgentBadgeText,
  type ShopSummary,
  type ShopType,
} from "@/lib/shops";
import { isServiceProfile, type ListingMode } from "@/lib/listing-modes";
import { classifyShop } from "@/lib/market-categories";
import { SectorPills, SectorTag } from "@/components/sector-pills";
import { VerifiedBadge } from "@/components/verified-badge";
import {
  parseSectorParams,
  placeShop,
  sectorCta,
  sectorPillLabel,
  type SectorPlacement,
  type SectorSlug,
} from "@/lib/sectors";

type ModeFilter = "ALL" | ShopType;

const MODE_OPTIONS: { value: ModeFilter; label: string }[] = [
  { value: "ALL", label: "All shops" },
  { value: "CATERING", label: "Catering" },
  { value: "FOOD_MENU", label: "Food & Menus" },
  { value: "PRODUCTS", label: "Products" },
];

const TURNAROUND_PILLS = [
  { hours: 3, label: "3h urgent" },
  { hours: 6, label: "6h" },
  { hours: 24, label: "24h" },
  { hours: 48, label: "2 days" },
];

function ModeIcon({ type }: { type: ShopType }) {
  if (type === "CATERING" || type === "FOOD_MENU") return <UtensilsCrossed className="size-3.5" aria-hidden="true" />;
  if (type === "SERVICES") return <Scissors className="size-3.5" aria-hidden="true" />;
  return <Package className="size-3.5" aria-hidden="true" />;
}

export function ShopsDirectory({ directory = "shops" }: { directory?: ListingMode }) {
  const isServices = directory === "services";
  const searchParams = useSearchParams();
  const router = useRouter();
  const isPreview = searchParams.get("preview") === "sample";

  // Old links such as /shops?type=SERVICES still work: they show Services on the Shops page.
  const legacyServices = !isServices && (searchParams.get("type") || "").toUpperCase() === "SERVICES";
  const [mode, setMode] = useState<ModeFilter>(() => {
    if (isServices || legacyServices) return "SERVICES";
    const raw = (searchParams.get("type") || "ALL").toUpperCase();
    return raw === "CATERING" || raw === "FOOD_MENU" || raw === "PRODUCTS" ? raw : "ALL";
  });
  const [query, setQuery] = useState(searchParams.get("q") || "");
  const [city, setCity] = useState(searchParams.get("city") || "");
  const [guests, setGuests] = useState(searchParams.get("guests") || "");
  const [hours, setHours] = useState(searchParams.get("hours") || "");
  const [urgentOnly, setUrgentOnly] = useState(searchParams.get("urgent") === "1");
  const [finderOpen, setFinderOpen] = useState(true);

  const [shops, setShops] = useState<ShopSummary[]>(isPreview ? PREVIEW_SAMPLE_SHOPS : []);
  const [loading, setLoading] = useState(!isPreview);
  const [error, setError] = useState("");
  const [signedIn, setSignedIn] = useState(false);
  const [savedOnly, setSavedOnly] = useState(searchParams.get("saved") === "1");
  // 5-sector browsing. Default: this directory's own sector (Services or Shops); other sectors open Market.
  const ownSector: SectorSlug = isServices ? "services" : "shops";
  const [sectorSel, setSectorSel] = useState<{ sector: SectorSlug | ""; subCategory: string }>(() => {
    const p = parseSectorParams(new URLSearchParams(searchParams.toString()));
    return p.sector ? p : { sector: isServices ? "services" : "shops", subCategory: "" };
  });
  const placementOf = (s: ShopSummary): SectorPlacement => {
    if (s.effectiveSector && ["events", "restaurants", "services", "shops", "churches"].includes(s.effectiveSector) && !s.isPreviewSample) {
      return { sector: s.effectiveSector as SectorSlug, subCategory: s.effectiveSubCategory ?? null };
    }
    const c = classifyShop(s);
    return placeShop({
      category: c.category,
      subcategory: c.subcategory,
      shopType: s.shopType,
      name: s.name,
      bio: s.bio,
      storedSector: s.sector,
      storedSubCategory: s.subCategory,
    });
  };
  const [savedShops, setSavedShops] = useState<ShopSummary[]>([]);
  const [savedLoading, setSavedLoading] = useState(false);
  const [savedError, setSavedError] = useState("");

  useEffect(() => {
    setSignedIn(isPreview || Boolean(getToken()));
  }, [isPreview]);

  useEffect(() => {
    if (!savedOnly) return;
    if (isPreview) {
      setSavedShops(
        PREVIEW_SAMPLE_SHOPS.map((s, i) => ({ ...s, savedByMe: s.savedByMe ?? i % 2 === 0, saveCount: s.saveCount ?? (i % 2 === 0 ? 3 + i : i) })).filter(
          (s) => s.savedByMe,
        ),
      );
      return;
    }
    if (!getToken()) {
      setSavedShops([]);
      return;
    }
    let cancelled = false;
    setSavedLoading(true);
    setSavedError("");
    fetchSavedShops()
      .then((res) => {
        if (!cancelled) setSavedShops((res.shops || []).map((s) => ({ ...s, savedByMe: true })));
      })
      .catch((e) => {
        if (!cancelled) setSavedError(e instanceof Error ? e.message : "Could not load your saved list right now.");
      })
      .finally(() => {
        if (!cancelled) setSavedLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [savedOnly, isPreview]);

  function onSaveChange(result: { shopId: string; saved: boolean; saveCount: number }) {
    setShops((prev) => applySaveResult(prev, result));
    setSavedShops((prev) => {
      if (!result.saved) return prev.filter((s) => s.id !== result.shopId);
      if (prev.some((s) => s.id === result.shopId)) return applySaveResult(prev, result);
      const found = shops.find((s) => s.id === result.shopId);
      return found ? [{ ...found, savedByMe: true, saveCount: result.saveCount }, ...prev] : prev;
    });
  }

  const parsedGuests = useMemo(() => {
    const n = parseInt(guests, 10);
    return Number.isFinite(n) && n > 0 ? n : null;
  }, [guests]);

  const parsedHours = useMemo(() => {
    const n = parseInt(hours, 10);
    return Number.isFinite(n) && n > 0 ? n : null;
  }, [hours]);

  const load = useCallback(async () => {
    if (isPreview) {
      const q = query.trim().toLowerCase();
      const c = city.trim().toLowerCase();
      const filtered = PREVIEW_SAMPLE_SHOPS.filter((s) => {
        if (mode === "ALL" ? !isServices && isServiceProfile(s) : s.shopType !== mode) return false;
        if (c && !s.city.toLowerCase().includes(c) && !s.serviceAreas.toLowerCase().includes(c)) return false;
        if (q && !s.name.toLowerCase().includes(q) && !s.bio.toLowerCase().includes(q)) return false;
        return matchesUrgentCatering(s, parsedGuests, parsedHours, urgentOnly);
      });
      setShops(isPreview ? filtered.map((s, i) => ({ ...s, savedByMe: s.savedByMe ?? i % 2 === 0, saveCount: s.saveCount ?? (i % 2 === 0 ? 3 + i : i) })) : filtered);
      setLoading(false);
      setError("");
      return;
    }

    setLoading(true);
    setError("");
    try {
      const res = await browseShops({
        type: isServices ? "SERVICES" : mode,
        city,
        q: query,
        guests: parsedGuests,
        neededWithinHours: parsedHours,
        urgentOnly,
      });
      const list = res.shops || [];
      // The Shops directory stays focused on shops (food, catering, products); Services have /services.
      setShops(mode === "ALL" && !isServices ? list.filter((s) => !isServiceProfile(s)) : list);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load shops right now.");
    } finally {
      setLoading(false);
    }
  }, [isPreview, mode, city, query, parsedGuests, parsedHours, urgentOnly, isServices]);

  useEffect(() => {
    void load();
  }, [load]);

  const visibleShops = useMemo(() => {
    if (!savedOnly) return shops;
    const q = query.trim().toLowerCase();
    return savedShops.filter((s) => {
      if (isServices ? !isServiceProfile(s) : isServiceProfile(s)) return false;
      if (!isServices && mode !== "ALL" && s.shopType !== mode) return false;
      if (q && !s.name.toLowerCase().includes(q) && !(s.bio || "").toLowerCase().includes(q)) return false;
      return true;
    });
  }, [savedOnly, shops, savedShops, isServices, mode, query]);
  const sectorShops = useMemo(() => {
    if (!sectorSel.sector || sectorSel.sector === ownSector) {
      if (!sectorSel.subCategory) return visibleShops;
      return visibleShops.filter((s) => placementOf(s).subCategory === sectorSel.subCategory);
    }
    // Restaurants are food profiles placed in Restaurants & Lounges; show them here too.
    return visibleShops.filter((s) => {
      const p = placementOf(s);
      return p.sector === sectorSel.sector && (!sectorSel.subCategory || p.subCategory === sectorSel.subCategory);
    });
  }, [visibleShops, sectorSel, ownSector]);
  const listLoading = savedOnly ? savedLoading : loading;

  const chip = (active: boolean) =>
    "inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition-colors " +
    (active ? "border-gold bg-gold text-ink" : "border-line bg-[var(--surface)] text-paper hover:border-gold");

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--gold-text)]">Azantix Marketplace</p>
          <h1 className="font-display text-3xl text-paper sm:text-4xl">{isServices ? "Services & Skills" : "Shops & Catering"}</h1>
          <p className="mt-1 text-sm text-muted">
            {isServices
              ? "Find local DJs, photographers, beauty pros, trades, tutors and other skilled service providers near you."
              : "Discover local food menus with custom add-ons, products, fashion, merch and emergency backup catering near your area."}
          </p>
          {isServices ? (
            <Link href="/shops" className="mt-2 inline-flex min-h-9 items-center text-sm font-semibold text-[var(--gold-text)] hover:underline">
              Looking for food or products? Browse Shops →
            </Link>
          ) : (
            <Link
              href="/services"
              className="mt-2 inline-flex min-h-9 items-center gap-1.5 rounded-full border border-gold/40 bg-gold/10 px-3.5 text-xs font-semibold text-[var(--gold-text)] hover:bg-gold/20"
            >
              <Scissors className="size-3.5" aria-hidden="true" />
              Browse Services
            </Link>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/market"
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-gold/40 bg-gold/10 px-3.5 text-sm font-semibold text-[var(--gold-text)] hover:bg-gold/20"
          >
            <Sparkles className="size-4" aria-hidden="true" />
            Market categories
          </Link>
          <Link
            href="/posts"
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-line bg-[var(--surface)] px-3.5 text-sm font-semibold text-paper hover:border-gold"
          >
            <MessageSquare className="size-4 text-[var(--gold-text)]" aria-hidden="true" />
            Posts
          </Link>
          <Link
            href={isServices ? "/services/manage" : "/shops/manage"}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-action px-4 text-sm font-semibold text-action-fg hover:bg-action-hover"
          >
            {isServices ? <Scissors className="size-4" aria-hidden="true" /> : <Store className="size-4" aria-hidden="true" />}
            {isServices ? "Offer a service" : "Open a shop"}
          </Link>
        </div>
      </div>

      <SectorPills
        sector={sectorSel.sector}
        subCategory={sectorSel.subCategory}
        onSector={(next) => {
          if (next && next !== ownSector && !(next === "restaurants" && ownSector === "shops")) {
            router.push("/market?sector=" + next + (isPreview ? "&preview=sample" : ""));
            return;
          }
          setSectorSel({ sector: next || ownSector, subCategory: "" });
        }}
        onSubCategory={(sub) => setSectorSel((v) => ({ ...v, subCategory: sub }))}
      />

      {isPreview && (
        <div className="rounded-xl border border-gold/40 bg-gold/10 px-3.5 py-2 text-xs font-semibold text-[var(--gold-text)]">
          Preview sample mode — showing clearly labelled sample listings for visual review.
        </div>
      )}

      {legacyServices && (
        <div className="rounded-xl border border-gold/40 bg-gold/10 px-3.5 py-2 text-xs font-semibold text-[var(--gold-text)]">
          Services now have their own page.{" "}
          <Link href="/services" className="underline">Browse Services →</Link>
        </div>
      )}

      {/* Mode pills */}
      {!isServices && (
      <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Shop categories">
        {MODE_OPTIONS.map((opt) => (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={mode === opt.value}
            onClick={() => setMode(opt.value)}
            className={chip(mode === opt.value)}
          >
            {opt.label}
          </button>
        ))}
        <button
          type="button"
          onClick={() => setFinderOpen((v) => !v)}
          className="ml-auto inline-flex min-h-9 items-center gap-1.5 rounded-full border border-gold/40 bg-gold/10 px-3 text-xs font-semibold text-[var(--gold-text)] hover:bg-gold/20"
        >
          <Flame className="size-3.5" aria-hidden="true" />
          {finderOpen ? "Hide Urgent Catering Finder" : "Urgent Catering Finder"}
        </button>
      </div>
      )}

      {/* Urgent Catering Finder */}
      {finderOpen && !isServices && (
        <section
          aria-label="Urgent Catering Finder"
          className="rounded-2xl border border-gold/40 bg-card p-4 shadow-sm sm:p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="inline-flex size-8 items-center justify-center rounded-xl bg-gold/15 text-[var(--gold-text)]">
                <Flame className="size-4" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-base font-bold text-paper">Urgent Catering &amp; Capacity Finder</h2>
                <p className="text-xs text-muted">
                  Catering fell through or planning a rush event? Find rated caterers nearby who can cover your guest count in time.
                </p>
              </div>
            </div>
            {(city || guests || hours || urgentOnly) && (
              <button
                type="button"
                onClick={() => {
                  setCity("");
                  setGuests("");
                  setHours("");
                  setUrgentOnly(false);
                }}
                className="text-xs font-semibold text-muted underline-offset-2 hover:text-paper hover:underline"
              >
                Reset filters
              </button>
            )}
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <label className="block">
              <span className="text-xs font-semibold text-muted">Area or city</span>
              <div className="mt-1 flex items-center gap-2 rounded-xl border border-line bg-input px-3">
                <MapPin className="size-4 shrink-0 text-muted" aria-hidden="true" />
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="e.g. Pretoria, Centurion"
                  className="min-h-10 w-full bg-transparent text-sm text-paper placeholder:text-muted focus:outline-none"
                />
              </div>
            </label>

            <label className="block">
              <span className="text-xs font-semibold text-muted">Guests to feed</span>
              <div className="mt-1 flex items-center gap-2 rounded-xl border border-line bg-input px-3">
                <Users className="size-4 shrink-0 text-muted" aria-hidden="true" />
                <input
                  type="number"
                  min={1}
                  value={guests}
                  onChange={(e) => setGuests(e.target.value)}
                  placeholder="e.g. 300"
                  className="min-h-10 w-full bg-transparent text-sm text-paper placeholder:text-muted focus:outline-none"
                />
              </div>
            </label>

            <label className="block">
              <span className="text-xs font-semibold text-muted">Needed within (hours)</span>
              <div className="mt-1 flex items-center gap-2 rounded-xl border border-line bg-input px-3">
                <Clock className="size-4 shrink-0 text-muted" aria-hidden="true" />
                <input
                  type="number"
                  min={1}
                  value={hours}
                  onChange={(e) => setHours(e.target.value)}
                  placeholder="e.g. 3"
                  className="min-h-10 w-full bg-transparent text-sm text-paper placeholder:text-muted focus:outline-none"
                />
              </div>
            </label>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {TURNAROUND_PILLS.map((pill) => {
                const active = parsedHours === pill.hours;
                return (
                  <button
                    key={pill.hours}
                    type="button"
                    onClick={() => setHours(active ? "" : String(pill.hours))}
                    className={chip(active)}
                  >
                    {pill.label}
                  </button>
                );
              })}
            </div>

            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-paper">
              <input
                type="checkbox"
                checked={urgentOnly}
                onChange={(e) => setUrgentOnly(e.target.checked)}
                className="size-4 accent-[var(--gold)]"
              />
              Urgent backup ready only
            </label>
          </div>
        </section>
      )}

      {/* Saved shortlist pill (signed-in explorers) */}
      {signedIn && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            aria-pressed={savedOnly}
            onClick={() => setSavedOnly((v) => !v)}
            className={chip(savedOnly)}
          >
            <Bookmark className={"size-3.5 " + (savedOnly ? "fill-current" : "")} aria-hidden="true" />
            Saved
          </button>
          {savedOnly && (
            <span className="text-xs text-muted">
              {isServices ? "Your bookmarked service providers" : "Your bookmarked shops and caterers"}
            </span>
          )}
        </div>
      )}

      {/* Search bar */}
      <label className="focus-shell flex min-h-11 items-center gap-2 rounded-xl border border-line bg-input px-3.5 text-muted focus-within:ring-2 focus-within:ring-gold">
        <Search className="size-4 shrink-0" aria-hidden="true" />
        <span className="sr-only">{isServices ? "Search services and skills" : "Search shops, dishes or catering"}</span>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={isServices ? "Search DJs, photographers, barbers, salons, tutors, trades…" : "Search dishes, catering platters, fashion, merch…"}
          className="min-h-11 w-full bg-transparent text-sm text-paper placeholder:text-muted focus:outline-none"
        />
      </label>

      {savedOnly && savedError && (
        <div role="alert" className="rounded-xl border border-danger/40 bg-danger/10 p-3 text-sm text-danger">
          {savedError}
        </div>
      )}

      {error && (
        <div role="alert" className="rounded-xl border border-danger/40 bg-danger/10 p-3 text-sm text-danger">
          {error}
        </div>
      )}

      {listLoading ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-48 animate-pulse rounded-2xl border border-line bg-card" />
          ))}
        </div>
      ) : sectorShops.length === 0 ? (
        <div className="rounded-2xl border border-line bg-card p-8 text-center">
          <Sparkles className="mx-auto size-8 text-[var(--gold-text)]" aria-hidden="true" />
          <h3 className="mt-3 font-display text-xl text-paper">
            {savedOnly
              ? isServices ? "No saved services yet" : "No saved shops yet"
              : isServices ? "No matching services yet" : "No matching shops yet"}
          </h3>
          <p className="mt-1 text-sm text-muted">
            {savedOnly
              ? "Tap the bookmark on any " + (isServices ? "service" : "shop") + " to keep it in your shortlist and find it here in one tap."
              : parsedGuests || parsedHours || city || query
              ? "Try widening your area, guest count, or turnaround hours."
              
              : isServices
                ? "Be one of the first local service providers on Azantix."
                : "Be one of the first local caterers, food kitchens, or shops on Azantix."}
          </p>
          <Link
            href={isServices ? "/services/manage" : "/shops/manage"}
            className="mt-4 inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-action px-4 text-sm font-semibold text-action-fg hover:bg-action-hover"
          >
            {isServices ? <Scissors className="size-4" aria-hidden="true" /> : <Store className="size-4" aria-hidden="true" />}
            {isServices ? "Offer a service" : "Open a shop"}
          </Link>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          <InfiniteList loop={!query.trim() && !savedOnly} resetKey={JSON.stringify([query, city, mode, sectorSel, guests, hours, urgentOnly, savedOnly])} pageSize={12}>
            {sectorShops.map((shop) => {
            const urgentText = urgentBadgeText(shop);
            const href = isPreview
              ? `/shops/${encodeURIComponent(shop.slug)}?preview=sample`
              : `/shops/${encodeURIComponent(shop.slug)}`;
            return (
              <Link
                key={shop.id}
                href={href}
                className="group flex flex-col justify-between rounded-2xl border border-line bg-card p-4 transition-colors hover:border-gold"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 rounded-full border border-gold/40 bg-gold/10 px-2.5 py-0.5 text-[11px] font-semibold text-[var(--gold-text)]">
                        <ModeIcon type={shop.shopType} />
                        {shopTypeLabel(shop.shopType)}
                      </span>
                      <SectorTag text={sectorPillLabel(placementOf(shop))} />
                      {shop.isPreviewSample && (
                        <span className="rounded-full border border-line bg-[var(--surface)] px-2 py-0.5 text-[10px] font-semibold text-muted">
                          Preview sample
                        </span>
                      )}
                    </div>
                    <span className="flex shrink-0 items-center gap-2">
                      {(shop.ratingCount || 0) > 0 && (
                        <span className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-paper">
                          <Star className="size-3.5 fill-[var(--gold)] text-[var(--gold)]" aria-hidden="true" />
                          {Number(shop.ratingAvg || 0).toFixed(1)}
                          <span className="font-normal text-muted">({shop.ratingCount || 0})</span>
                        </span>
                      )}
                      <ShopSaveButton
                        shopId={shop.id}
                        shopName={shop.name}
                        saved={shop.savedByMe === true}
                        saveCount={shop.saveCount}
                        preview={isPreview}
                        onChange={onSaveChange}
                      />
                    </span>
                  </div>

                  <h3 className="mt-2.5 flex flex-wrap items-center gap-1.5 font-display text-xl text-paper group-hover:text-[var(--gold-text)]">
                    {shop.name}
                    <VerifiedBadge verified={shop.isVerified} />
                  </h3>
                  <p className="mt-1 line-clamp-2 text-sm text-muted">{shop.bio || (isServices ? "Local Azantix service provider" : "Local Azantix shop")}</p>

                  {urgentText && (
                    <div className="mt-3 inline-flex items-center gap-1.5 rounded-xl border border-gold/40 bg-gold/15 px-2.5 py-1 text-xs font-semibold text-[var(--gold-text)]">
                      <Flame className="size-3.5 shrink-0" aria-hidden="true" />
                      <span>{urgentText}</span>
                    </div>
                  )}
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-xs text-muted">
                  <span className="inline-flex items-center gap-1 truncate">
                    <MapPin className="size-3.5 shrink-0 text-[var(--gold-text)]" aria-hidden="true" />
                    <span className="truncate">
                      {shop.city || "South Africa"}
                      {shop.serviceAreas ? ` · ${shop.serviceAreas}` : ""}
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-2">
                    {shop.minPriceCents != null && <span className="font-semibold text-paper">From {formatZar(shop.minPriceCents)}</span>}
                    <span className="inline-flex min-h-7 items-center rounded-full bg-[#059669] px-2.5 text-[11px] font-semibold text-[#121212]">
                      {sectorCta(placementOf(shop).sector, "shop")}
                    </span>
                  </span>
                </div>
              </Link>
            );
          })}
          </InfiniteList>
        </div>
      )}
    </div>
  );
}
