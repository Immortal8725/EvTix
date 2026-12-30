"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  BriefcaseBusiness,
  ChevronDown,
  ExternalLink,
  Flame,
  ImageIcon,
  Megaphone,
  Plus,
  Scissors,
  Send,
  Store,
  Trash2,
  UserRound,
  X,
} from "lucide-react";
import { getToken } from "@/lib/api";
import { PhotoPicker } from "@/components/photo-picker";
import { LocationPinInput, EMPTY_PIN, type LocationPinValue } from "@/components/location-pin-input";
import { ShopReservationsCard } from "@/components/shop-reservations-card";
import { PayoutsSettlementInfo } from "@/components/payouts-settlement-info";
import { VerifiedBadge } from "@/components/verified-badge";
import { sectorBySlug, shopTypeForSector, isSector, type SectorSlug } from "@/lib/sectors";
import {
  addShopItem,
  createShop,
  createSocialPost,
  deleteShopItem,
  fetchMyShops,
  formatZar,
  pricingUnitLabel,
  updateShop,
  type PricingUnit,
  type ShopSummary,
  type ShopType,
} from "@/lib/shops";
import {
  SHOP_MARKET_CATEGORIES,
  defaultMarketCategoryForShopType,
  formatItemMarketCategory,
  marketCategory,
  type MarketCategorySlug,
} from "@/lib/market-categories";
import {
  LISTING_MANAGER_COPY,
  MODE_MARKET_CATEGORIES,
  SHOP_TYPE_OPTIONS,
  defaultPricingUnitForMode,
  defaultShopTypeForMode,
  filterProfilesForMode,
  type ListingMode,
} from "@/lib/listing-modes";

/**
 * Shared management UI for Services (/services/manage) and Shops (/shops/manage).
 * Both reuse the existing /api/v1/shops endpoints; mode decides the copy, defaults and which
 * of the user's profiles are shown (SERVICES profiles vs FOOD_MENU / PRODUCTS / CATERING shops).
 *
 * "Zero clutter, one clear job per screen":
 * - No profile yet (or "+ New"): a 3-field Quick Setup; everything else sits in a collapsed
 *   "Add photo, bio & more details (optional)" section.
 * - Profile exists: a compact header card and 3 tabs, each with one job:
 *   My Services / Items (default), Profile, Promote.
 */

type AddonDraft = { name: string; priceRands: string };
type WorkspaceTab = "listings" | "profile" | "promote";

/** Deep Emerald primary action, the same in dark and light mode. */
const emeraldBtn =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#059669] px-5 text-sm font-semibold text-[#121212] hover:bg-[#10B981] disabled:opacity-60";

const pill = (active: boolean) =>
  "inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-full border px-4 text-sm font-semibold transition-colors " +
  (active ? "border-gold bg-gold text-ink" : "border-line bg-[var(--surface)] text-paper hover:border-gold");

const summaryCls =
  "flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 rounded-xl border border-line bg-[var(--surface)] px-4 text-sm font-semibold text-paper hover:border-gold [&::-webkit-details-marker]:hidden";

/** Shop type pills on Shops quick setup, in the order Food & Menu, Products, Catering. */
const SHOP_TYPE_PILL_ORDER: ShopType[] = ["FOOD_MENU", "PRODUCTS", "CATERING"];
const SHOP_TYPE_PILL_LABEL: Record<string, string> = {
  FOOD_MENU: "Food & Menu",
  PRODUCTS: "Products",
  CATERING: "Catering",
};

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return (parts.slice(0, 2).map((p) => p[0]).join("") || "?").toUpperCase();
}

export function ListingManager({ mode }: { mode: ListingMode }) {
  const copy = LISTING_MANAGER_COPY[mode];
  const isServices = mode === "services";
  const defaultType = defaultShopTypeForMode(mode);
  const defaultUnit = defaultPricingUnitForMode(mode);
  const categoryChoices = SHOP_MARKET_CATEGORIES.filter((c) => MODE_MARKET_CATEGORIES[mode].includes(c.slug));
  const categoryFor = (t: ShopType | string | null | undefined): MarketCategorySlug => {
    const d = defaultMarketCategoryForShopType(t);
    return MODE_MARKET_CATEGORIES[mode].includes(d) ? d : isServices ? "services" : "food";
  };
  const [signedIn, setSignedIn] = useState(false);
  const [shops, setShops] = useState<ShopSummary[]>([]);
  const [otherModeProfiles, setOtherModeProfiles] = useState<ShopSummary[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  // Workspace view
  const [tab, setTab] = useState<WorkspaceTab>("listings");
  const [creatingNew, setCreatingNew] = useState(false);
  // Sector-first create flow (?sector=restaurants | services | shops): one-tap sub-category chips.
  const [sectorChoice, setSectorChoice] = useState<SectorSlug | "">("");
  const [subCategoryChoice, setSubCategoryChoice] = useState("");
  // null = automatic: open when the profile has no listings yet.
  const [addOpenChoice, setAddOpenChoice] = useState<boolean | null>(null);

  // Profile form
  const [name, setName] = useState("");
  const [shopType, setShopType] = useState<ShopType>(mode === "services" ? "SERVICES" : "FOOD_MENU");
  const [bio, setBio] = useState("");
  const [city, setCity] = useState("");
  const [serviceAreas, setServiceAreas] = useState("");
  const [whatsappOrPhone, setWhatsappOrPhone] = useState("");
  const [pinValue, setPinValue] = useState<LocationPinValue>(EMPTY_PIN);
  const [pinCleared, setPinCleared] = useState(false);
  const [minGuests, setMinGuests] = useState("");
  const [maxGuests, setMaxGuests] = useState("");
  const [leadTimeHours, setLeadTimeHours] = useState("");
  const [urgentAvailable, setUrgentAvailable] = useState(false);
  const [urgentMaxGuests, setUrgentMaxGuests] = useState("");
  const [urgentLeadTimeHours, setUrgentLeadTimeHours] = useState("");
  const [savingShop, setSavingShop] = useState(false);

  useEffect(() => {
    const raw = (new URLSearchParams(window.location.search).get("sector") || "").toLowerCase();
    if (!isSector(raw)) return;
    if (mode === "services" && raw !== "services") return;
    if (mode === "shops" && raw === "services") return;
    setSectorChoice(raw);
    const t = shopTypeForSector(raw);
    if (t && mode === "shops") setShopType(t);
  }, [mode]);
  const [logoUrl, setLogoUrl] = useState("");
  const [coverUrl, setCoverUrl] = useState("");
  const [shopPhotoBusy, setShopPhotoBusy] = useState(false);

  // New item form
  const [itemCategory, setItemCategory] = useState("Menu");
  // Market taxonomy picker for new items; "custom" falls back to free text.
  const [itemMarketCat, setItemMarketCat] = useState<MarketCategorySlug | "custom">(mode === "services" ? "services" : "food");
  const [itemMarketSub, setItemMarketSub] = useState("");
  const [itemCustomCategory, setItemCustomCategory] = useState("");
  const [itemName, setItemName] = useState("");
  const [itemDescription, setItemDescription] = useState("");
  const [itemPriceRands, setItemPriceRands] = useState("");
  const [itemUnit, setItemUnit] = useState<PricingUnit>(mode === "services" ? "PER_SESSION" : "PER_ITEM");
  const [itemDuration, setItemDuration] = useState("");
  const [addons, setAddons] = useState<AddonDraft[]>([{ name: "", priceRands: "" }]);
  const [savingItem, setSavingItem] = useState(false);
  const [itemPhotoUrl, setItemPhotoUrl] = useState("");
  const [itemPhotoBusy, setItemPhotoBusy] = useState(false);

  // Quick post form
  const [postCaption, setPostCaption] = useState("");
  const [postImageUrl, setPostImageUrl] = useState("");
  const [posting, setPosting] = useState(false);
  const [postPhotoBusy, setPostPhotoBusy] = useState(false);

  const activeShop = shops.find((s) => s.id === activeId) ?? null;
  // Keeps the chosen profile selected after saves without re-running the loader on every switch.
  const activeIdRef = useRef<string | null>(null);
  useEffect(() => {
    activeIdRef.current = activeId;
  }, [activeId]);
  // After creating a profile, select it on the next load.
  const preferIdRef = useRef<string | null>(null);

  const hydrateForm = useCallback((shop: ShopSummary | null) => {
    if (!shop) {
      setName("");
      setShopType(isServices ? defaultType : "FOOD_MENU");
      setItemMarketCat(isServices ? "services" : "food");
      setItemUnit(defaultUnit);
      setBio("");
      setCity("");
      setServiceAreas("");
      setWhatsappOrPhone("");
      setPinValue(EMPTY_PIN);
      setPinCleared(false);
      setMinGuests("");
      setMaxGuests("");
      setLeadTimeHours("");
      setUrgentAvailable(false);
      setUrgentMaxGuests("");
      setUrgentLeadTimeHours("");
      setLogoUrl("");
      setCoverUrl("");
      return;
    }
    setName(shop.name || "");
    const t = shop.shopType || "FOOD_MENU";
    // Keep the profile in its own mode: a Services profile always stays SERVICES.
    setShopType(isServices ? "SERVICES" : t === "SERVICES" ? "CATERING" : t);
    setItemMarketCat(categoryFor(isServices ? "SERVICES" : t));
    setItemUnit(defaultUnit);
    setItemMarketSub("");
    setBio(shop.bio || "");
    setCity(shop.city || "");
    setServiceAreas(shop.serviceAreas || "");
    setWhatsappOrPhone(shop.whatsappOrPhone || "");
    setPinValue({
      latitude: shop.latitude != null ? Number(shop.latitude) : null,
      longitude: shop.longitude != null ? Number(shop.longitude) : null,
      mapsUrl: shop.mapsUrl || null,
    });
    setPinCleared(false);
    setMinGuests(shop.minGuests != null ? String(shop.minGuests) : "");
    setMaxGuests(shop.maxGuests != null ? String(shop.maxGuests) : "");
    setLeadTimeHours(shop.leadTimeHours != null ? String(shop.leadTimeHours) : "");
    setUrgentAvailable(!!shop.urgentAvailable);
    setUrgentMaxGuests(shop.urgentMaxGuests != null ? String(shop.urgentMaxGuests) : "");
    setUrgentLeadTimeHours(shop.urgentLeadTimeHours != null ? String(shop.urgentLeadTimeHours) : "");
    setLogoUrl(shop.logoUrl || "");
    setCoverUrl(shop.coverUrl || "");
  }, [defaultType, defaultUnit, isServices]);

  const load = useCallback(async () => {
    const token = getToken();
    setSignedIn(!!token);
    if (!token) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await fetchMyShops();
      const all = res.shops || [];
      const mine = filterProfilesForMode(all, mode);
      setShops(mine);
      setOtherModeProfiles(filterProfilesForMode(all, isServices ? "shops" : "services"));
      if (mine.length > 0) {
        const wanted = preferIdRef.current ?? activeIdRef.current;
        preferIdRef.current = null;
        const chosen = mine.find((s) => s.id === wanted) ?? mine[0];
        setActiveId(chosen.id);
        hydrateForm(chosen);
      } else {
        setActiveId(null);
        hydrateForm(null);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : copy.loadError);
    } finally {
      setLoading(false);
    }
  }, [hydrateForm, mode, isServices, copy.loadError]);

  useEffect(() => {
    void load();
  }, [load]);

  async function saveShop(e: React.FormEvent) {
    e.preventDefault();
    setSavingShop(true);
    setError("");
    setNotice("");
    const editing = creatingNew ? null : activeShop;
    const payload = {
      name,
      shopType: isServices ? ("SERVICES" as ShopType) : shopType,
      bio,
      logoUrl: logoUrl || null,
      coverUrl: coverUrl || null,
      city,
      serviceAreas,
      whatsappOrPhone: whatsappOrPhone || null,
      active: true,
      minGuests: minGuests ? parseInt(minGuests, 10) : null,
      maxGuests: maxGuests ? parseInt(maxGuests, 10) : null,
      leadTimeHours: leadTimeHours ? parseInt(leadTimeHours, 10) : null,
      urgentAvailable,
      urgentMaxGuests: urgentAvailable && urgentMaxGuests ? parseInt(urgentMaxGuests, 10) : null,
      urgentLeadTimeHours: urgentAvailable && urgentLeadTimeHours ? parseInt(urgentLeadTimeHours, 10) : null,
      // Only send the sector when the owner came through the sector-first flow or picked a sub-category.
      ...(sectorChoice ? { sector: sectorChoice, subCategory: subCategoryChoice } : {}),
      // Optional map pin: send it when set, or ask the server to clear a pin the owner removed.
      ...(pinValue.latitude != null || pinValue.longitude != null || pinValue.mapsUrl
        ? { latitude: pinValue.latitude, longitude: pinValue.longitude, mapsUrl: pinValue.mapsUrl }
        : pinCleared
          ? { clearLocation: true }
          : {}),
    };
    try {
      if (editing) {
        await updateShop(editing.id, payload);
        setNotice(copy.updatedNotice);
      } else {
        const created = await createShop(payload);
        if (created && created.id) preferIdRef.current = created.id;
        setNotice(copy.createdNotice);
        // Land on the Listings tab with the quick-add form ready.
        setCreatingNew(false);
        setTab("listings");
        setAddOpenChoice(true);
      }
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : copy.saveError);
    } finally {
      setSavingShop(false);
    }
  }

  async function handleAddItem(e: React.FormEvent) {
    e.preventDefault();
    if (!activeShop) return;
    setSavingItem(true);
    setError("");
    setNotice("");
    const priceCents = Math.round((parseFloat(itemPriceRands || "0") || 0) * 100);
    const parsedAddons = addons
      .filter((a) => a.name.trim())
      .map((a) => ({
        name: a.name.trim(),
        priceCents: Math.round((parseFloat(a.priceRands || "0") || 0) * 100),
      }));
    try {
      await addShopItem(activeShop.id, {
        category:
          itemMarketCat === "custom"
            ? itemCustomCategory.trim() || "General"
            : formatItemMarketCategory(itemMarketCat, itemMarketSub) || itemCategory || "General",
        name: itemName,
        description: itemDescription,
        priceCents,
        pricingUnit: itemUnit,
        durationMinutes: itemDuration ? parseInt(itemDuration, 10) : null,
        photoUrl: itemPhotoUrl || null,
        addons: parsedAddons,
        available: true,
      });
      setItemName("");
      setItemDescription("");
      setItemPriceRands("");
      setItemDuration("");
      setAddons([{ name: "", priceRands: "" }]);
      setItemPhotoUrl("");
      setItemMarketSub("");
      setNotice(copy.itemAddedNotice);
      setAddOpenChoice(false);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add item.");
    } finally {
      setSavingItem(false);
    }
  }

  async function handleDeleteItem(itemId: string) {
    if (!activeShop) return;
    try {
      await deleteShopItem(activeShop.id, itemId);
      setNotice(isServices ? "Service removed." : "Item removed.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete item.");
    }
  }

  async function handlePublishPost(e: React.FormEvent) {
    e.preventDefault();
    if (!activeShop) return;
    setPosting(true);
    setError("");
    setNotice("");
    try {
      await createSocialPost({
        shopId: activeShop.id,
        caption: postCaption,
        imageUrl: postImageUrl || null,
        city: activeShop.city,
      });
      setPostCaption("");
      setPostImageUrl("");
      setNotice(copy.postNotice);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not publish post.");
    } finally {
      setPosting(false);
    }
  }

  function selectProfile(s: ShopSummary) {
    setActiveId(s.id);
    hydrateForm(s);
    setAddOpenChoice(null);
    setNotice("");
    setError("");
  }

  function startNew() {
    hydrateForm(null);
    setCreatingNew(true);
    setNotice("");
    setError("");
  }

  function cancelNew() {
    setCreatingNew(false);
    if (activeShop) hydrateForm(activeShop);
  }

  if (loading) {
    return <div className="mx-auto max-w-3xl py-10 text-sm text-muted">{copy.loading}</div>;
  }

  if (!signedIn) {
    return (
      <div className="mx-auto max-w-xl space-y-4 rounded-2xl border border-line bg-card p-6 text-center">
        {isServices ? (
          <Scissors className="mx-auto size-8 text-[var(--gold-text)]" aria-hidden="true" />
        ) : (
          <Store className="mx-auto size-8 text-[var(--gold-text)]" aria-hidden="true" />
        )}
        <h1 className="font-display text-2xl text-paper">{copy.signedOutTitle}</h1>
        <p className="text-sm text-muted">{copy.signedOutBody}</p>
        <Link
          href={"/login?next=" + copy.managePath}
          className={emeraldBtn}
        >
          Sign in to continue
        </Link>
      </div>
    );
  }

  const inputCls =
    "mt-1 w-full rounded-xl border border-line bg-input px-3 py-2.5 text-sm text-paper placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-gold";

  const showQuickSetup = creatingNew || !activeShop;
  const items = activeShop?.items ?? [];
  const addOpen = addOpenChoice ?? items.length === 0;

  const notices = (
    <>
      {notice && (
        <div role="status" className="rounded-xl border border-gold/40 bg-gold/10 p-3 text-sm font-semibold text-[var(--gold-text)]">
          {notice}
        </div>
      )}
      {error && (
        <div role="alert" className="rounded-xl border border-danger/40 bg-danger/10 p-3 text-sm text-danger">
          {error}
        </div>
      )}
    </>
  );

  const crossBanner = otherModeProfiles.length > 0 && (
    <Link
      href={copy.crossLinkHref}
      className="flex items-center justify-between gap-3 rounded-2xl border border-gold/40 bg-gold/10 p-3.5 text-sm hover:bg-gold/15"
    >
      <span className="min-w-0">
        <span className="block font-semibold text-paper">
          {isServices ? "You also sell from a shop: " : "You also offer services: "}
          <span className="text-[var(--gold-text)]">{otherModeProfiles.map((s) => s.name).join(", ")}</span>
        </span>
        <span className="block text-xs text-muted">
          {isServices ? "Manage your shop separately under My Shop." : "Your services are managed separately under My Services, so nothing is lost."}
        </span>
      </span>
      <span className="shrink-0 text-xs font-semibold text-[var(--gold-text)]">{isServices ? "My Shop →" : "My Services →"}</span>
    </Link>
  );

  const capacityFields = (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="block">
          <span className="text-xs font-semibold text-muted">Min guests</span>
          <input type="number" min={1} value={minGuests} onChange={(e) => setMinGuests(e.target.value)} placeholder="e.g. 20" className={inputCls} />
        </label>
        <label className="block">
          <span className="text-xs font-semibold text-muted">Max guests</span>
          <input type="number" min={1} value={maxGuests} onChange={(e) => setMaxGuests(e.target.value)} placeholder="e.g. 500" className={inputCls} />
        </label>
        <label className="block">
          <span className="text-xs font-semibold text-muted">{isServices ? "Notice needed (hours)" : "Standard notice (hours)"}</span>
          <input type="number" min={1} value={leadTimeHours} onChange={(e) => setLeadTimeHours(e.target.value)} placeholder="e.g. 24" className={inputCls} />
        </label>
      </div>
      <label className="inline-flex cursor-pointer items-center gap-2 pt-1 text-xs font-semibold text-paper">
        <input
          type="checkbox"
          checked={urgentAvailable}
          onChange={(e) => setUrgentAvailable(e.target.checked)}
          className="size-4 accent-[var(--gold)]"
        />
        {copy.urgentLabel}
      </label>
      {urgentAvailable && (
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="text-xs font-semibold text-muted">Urgent max guests</span>
            <input required type="number" min={1} value={urgentMaxGuests} onChange={(e) => setUrgentMaxGuests(e.target.value)} placeholder="e.g. 300" className={inputCls} />
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-muted">Urgent turnaround (hours)</span>
            <input required type="number" min={1} value={urgentLeadTimeHours} onChange={(e) => setUrgentLeadTimeHours(e.target.value)} placeholder="e.g. 3" className={inputCls} />
          </label>
        </div>
      )}
    </div>
  );

  const photoFields = (
    <div className="grid gap-4 sm:grid-cols-[auto_1fr]">
      <PhotoPicker label={copy.logoLabel} hint="Square works best" preview="square" value={logoUrl} onChange={setLogoUrl} onBusyChange={setShopPhotoBusy} />
      <PhotoPicker
        label="Cover photo"
        hint={isServices ? "Wide photo for your service page" : "Wide photo for your storefront"}
        value={coverUrl}
        onChange={setCoverUrl}
        onBusyChange={setShopPhotoBusy}
      />
    </div>
  );

  const bioField = (
    <label className="block">
      <span className="text-xs font-semibold text-muted">{copy.aboutLabel}</span>
      <textarea rows={3} value={bio} onChange={(e) => setBio(e.target.value)} placeholder={copy.aboutPlaceholder} className={inputCls} />
    </label>
  );

  const areasField = (
    <label className="block">
      <span className="text-xs font-semibold text-muted">{copy.areasLabel}</span>
      <input value={serviceAreas} onChange={(e) => setServiceAreas(e.target.value)} placeholder="e.g. Hatfield, Sunnyside, Centurion, Midrand" className={inputCls} />
    </label>
  );

  const topBar = (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <Link href={copy.browsePath} className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-paper">
        <ArrowLeft className="size-4" aria-hidden="true" />
        {copy.backLabel}
      </Link>
      <Link href={copy.crossLinkHref} className="text-sm font-semibold text-[var(--gold-text)] hover:underline">
        {copy.crossLinkLabel}
      </Link>
    </div>
  );

  // ---------------------------------------------------------------- Quick Setup
  if (showQuickSetup) {
    return (
      <div className="mx-auto max-w-xl space-y-5" data-testid="quick-setup">
        {topBar}
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--gold-text)]">{copy.eyebrow}</p>
          <h1 className="font-display text-3xl text-paper">
            {sectorChoice === "restaurants"
              ? "New restaurant or lounge"
              : creatingNew ? (isServices ? "New service profile" : "New shop") : copy.title}
          </h1>
          <p className="mt-1 text-sm text-muted">
            {isServices
              ? "Three quick details and you're ready to add your first service."
              : "Three quick details and you're ready to add your first item."}
          </p>
        </div>

        {notices}
        {crossBanner}

        <form onSubmit={saveShop} className="space-y-4 rounded-2xl border border-line bg-card p-5">
          <label className="block">
            <span className="text-xs font-semibold text-muted">{copy.nameLabel}</span>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={isServices ? "e.g. Kabelo Photography" : "e.g. Mama's Kitchen"}
              className={inputCls}
            />
          </label>

          {!isServices && (
            <fieldset>
              <legend className="text-xs font-semibold text-muted">What do you sell?</legend>
              <div className="mt-1.5 flex flex-wrap gap-2" role="radiogroup" aria-label="Shop type">
                {SHOP_TYPE_PILL_ORDER.filter((v) => SHOP_TYPE_OPTIONS.shops.some((o) => o.value === v)).map((v) => (
                  <button
                    key={v}
                    type="button"
                    role="radio"
                    aria-checked={shopType === v}
                    onClick={() => setShopType(v)}
                    className={pill(shopType === v)}
                  >
                    {SHOP_TYPE_PILL_LABEL[v]}
                  </button>
                ))}
              </div>
            </fieldset>
          )}

          {sectorChoice && sectorBySlug(sectorChoice) && (
            <fieldset data-testid="sector-subcategory-chips">
              <legend className="text-xs font-semibold text-muted">
                {sectorBySlug(sectorChoice)!.label} · pick a sub-category (optional)
              </legend>
              <div className="mt-1.5 flex flex-wrap gap-2" role="radiogroup" aria-label="Sub-category">
                {sectorBySlug(sectorChoice)!.subcategories.map((sc) => (
                  <button
                    key={sc.slug}
                    type="button"
                    role="radio"
                    aria-checked={subCategoryChoice === sc.slug}
                    onClick={() => setSubCategoryChoice(subCategoryChoice === sc.slug ? "" : sc.slug)}
                    className={pill(subCategoryChoice === sc.slug)}
                  >
                    {sc.label}
                  </button>
                ))}
              </div>
              {sectorChoice === "restaurants" && (
                <p className="mt-1.5 text-xs text-muted">After this step you can switch on table reservations in one tap.</p>
              )}
            </fieldset>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs font-semibold text-muted">City</span>
              <input value={city} onChange={(e) => setCity(e.target.value)} placeholder="e.g. Pretoria" className={inputCls} />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-muted">WhatsApp / phone (optional)</span>
              <input
                type="tel"
                value={whatsappOrPhone}
                onChange={(e) => setWhatsappOrPhone(e.target.value)}
                placeholder="e.g. 082 123 4567"
                className={inputCls}
              />
            </label>
          </div>

          <details className="group rounded-xl" data-testid="shop-location-pin" key={pinValue.latitude != null || !!pinValue.mapsUrl ? "pinned" : "nopin"} {...(pinValue.latitude != null || pinValue.mapsUrl ? { open: true } : {})}>
            <summary className={summaryCls}>
              <span>Map pin for directions (optional)</span>
            </summary>
            <div className="mt-2">
              <LocationPinInput
                value={pinValue}
                onChange={(next) => {
                  setPinCleared(next.latitude == null && next.longitude == null && !next.mapsUrl);
                  setPinValue(next);
                }}
                label="Help customers find you"
                city={city}
              />
            </div>
          </details>

          <details className="group rounded-xl">
            <summary className={summaryCls}>
              <span>Add photo, bio &amp; more details (optional)</span>
              <ChevronDown className="size-4 shrink-0 text-muted transition-transform group-open:rotate-180" aria-hidden="true" />
            </summary>
            <div className="mt-3 space-y-4 rounded-xl border border-line p-4">
              {photoFields}
              {bioField}
              {areasField}
              <div className="space-y-3 rounded-xl border border-gold/30 bg-[var(--surface)] p-4">
                <div className="flex items-center gap-2">
                  <Flame className="size-4 text-[var(--gold-text)]" aria-hidden="true" />
                  <h3 className="text-sm font-bold text-paper">{copy.capacityHeading}</h3>
                </div>
                {capacityFields}
              </div>
            </div>
          </details>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button type="submit" disabled={savingShop || shopPhotoBusy} className={emeraldBtn + " w-full sm:w-auto"}>
              {savingShop ? "Creating…" : isServices ? "Create & add my first service" : "Open shop & add first item"}
            </button>
            {creatingNew && (
              <button
                type="button"
                onClick={cancelNew}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-line px-4 text-sm font-semibold text-paper hover:border-gold"
              >
                <X className="size-4" aria-hidden="true" />
                Cancel
              </button>
            )}
          </div>
        </form>
      </div>
    );
  }

  // ---------------------------------------------------------------- 3-tab workspace
  const tabs: { id: WorkspaceTab; label: string; icon: typeof Store }[] = [
    { id: "listings", label: isServices ? "My Services" : "Items", icon: isServices ? Scissors : Store },
    { id: "profile", label: "Profile", icon: UserRound },
    { id: "promote", label: "Promote", icon: Megaphone },
  ];
  const addLabel = isServices ? "+ Add a service" : "+ Add an item";

  return (
    <div className="mx-auto max-w-3xl space-y-4" data-testid="listing-workspace">
      {topBar}

      {/* Compact header card */}
      <div className="rounded-2xl border border-line bg-card p-4">
        <div className="flex items-center gap-3">
          {activeShop.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={activeShop.logoUrl} alt="" className="size-12 shrink-0 rounded-full border border-line object-cover" />
          ) : (
            <span className="flex size-12 shrink-0 items-center justify-center rounded-full border border-gold/40 bg-gold/15 text-sm font-bold text-[var(--gold-text)]">
              {initials(activeShop.name)}
            </span>
          )}
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--gold-text)]">{copy.eyebrow}</p>
            <h1 className="flex flex-wrap items-center gap-1.5 break-words font-display text-xl leading-tight text-paper">
              {activeShop.name}
              <VerifiedBadge verified={activeShop.isVerified} />
            </h1>
            <p className="truncate text-xs text-muted">{activeShop.city || "South Africa"}</p>
          </div>
          <Link
            href={`/shops/${encodeURIComponent(activeShop.slug)}`}
            className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border border-gold/50 bg-gold/10 px-3 text-xs font-semibold text-[var(--gold-text)] hover:bg-gold/20"
          >
            <ExternalLink className="size-3.5" aria-hidden="true" />
            View live page
          </Link>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          {shops.length > 1 && (
            <div className="flex flex-wrap gap-1.5" role="tablist" aria-label={isServices ? "Your service profiles" : "Your shops"}>
              {shops.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  role="tab"
                  aria-selected={s.id === activeId}
                  onClick={() => selectProfile(s)}
                  className={
                    "inline-flex min-h-8 items-center rounded-full border px-3 text-xs font-semibold transition-colors " +
                    (s.id === activeId ? "border-gold bg-gold text-ink" : "border-line bg-[var(--surface)] text-paper hover:border-gold")
                  }
                >
                  {s.name}
                </button>
              ))}
            </div>
          )}
          <button
            type="button"
            onClick={startNew}
            className="ml-auto inline-flex min-h-8 items-center gap-1 rounded-full border border-line px-3 text-xs font-semibold text-paper hover:border-gold"
          >
            <Plus className="size-3.5" aria-hidden="true" />
            New
          </button>
        </div>
      </div>

      {crossBanner}
      {notices}

      {/* 3 pill tabs */}
      <div className="grid grid-cols-3 gap-1.5 rounded-full border border-line bg-card p-1.5" role="tablist" aria-label={isServices ? "My Services workspace" : "My Shop workspace"}>
        {tabs.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            role="tab"
            id={`listing-tab-${id}`}
            aria-selected={tab === id}
            aria-controls={`listing-panel-${id}`}
            onClick={() => setTab(id)}
            className={
              "inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full px-2 text-sm font-semibold transition-colors " +
              (tab === id ? "bg-gold text-ink" : "text-paper hover:bg-[var(--surface)]")
            }
          >
            <Icon className="size-4" aria-hidden="true" />
            {label}
          </button>
        ))}
      </div>

      {/* Tab 1: Listings */}
      {tab === "listings" && (
        <section
          role="tabpanel"
          id="listing-panel-listings"
          aria-labelledby="listing-tab-listings"
          className="space-y-4 rounded-2xl border border-line bg-card p-4 sm:p-5"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-xl text-paper">
              {isServices ? "My Services" : "Items"}
              <span className="ml-2 text-sm font-normal text-muted">{items.length}</span>
            </h2>
            {items.length > 0 && (
              <button
                type="button"
                onClick={() => setAddOpenChoice(!addOpen)}
                aria-expanded={addOpen}
                className={
                  addOpen
                    ? "inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-line px-3.5 text-sm font-semibold text-paper hover:border-gold"
                    : emeraldBtn + " !min-h-10 !px-3.5"
                }
              >
                {addOpen ? <X className="size-4" aria-hidden="true" /> : <Plus className="size-4" aria-hidden="true" />}
                {addOpen ? "Close" : addLabel}
              </button>
            )}
          </div>

          {items.length > 0 ? (
            <ul className="space-y-2">
              {items.map((item) => (
                <li key={item.id} className="flex items-center gap-3 rounded-xl border border-line bg-[var(--surface)] p-2.5">
                  {item.photoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={item.photoUrl} alt="" className="size-14 shrink-0 rounded-lg object-cover" />
                  ) : (
                    <span className="flex size-14 shrink-0 items-center justify-center rounded-lg border border-line bg-card text-[var(--gold-text)]">
                      <ImageIcon className="size-5" aria-hidden="true" />
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-bold text-paper">{item.name}</div>
                    <div className="text-sm font-semibold text-[var(--gold-text)]">
                      {formatZar(item.priceCents)} <span className="text-xs font-normal text-muted">{pricingUnitLabel(item.pricingUnit)}</span>
                    </div>
                    <div className="truncate text-[11px] text-muted">
                      {item.category}
                      {item.durationMinutes ? ` · ${item.durationMinutes} min` : ""}
                      {item.addons.length > 0 ? ` · ${item.addons.length} add-ons` : ""}
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label={`Remove ${item.name}`}
                    onClick={() => handleDeleteItem(item.id)}
                    className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg border border-line text-muted hover:border-danger hover:text-danger"
                  >
                    <Trash2 className="size-4" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            !addOpen && (
              <p className="text-sm text-muted">
                {isServices ? "No services yet. Add your first one below." : "No items yet. Add your first one below."}
              </p>
            )
          )}

          {items.length === 0 && !addOpen && (
            <button type="button" onClick={() => setAddOpenChoice(true)} className={emeraldBtn + " w-full"}>
              <Plus className="size-4" aria-hidden="true" />
              {addLabel}
            </button>
          )}

          {addOpen && (
            <form onSubmit={handleAddItem} className="space-y-3 rounded-xl border border-gold/30 p-3.5 sm:p-4" data-testid="quick-add-form">
              <h3 className="text-sm font-bold text-paper">{isServices ? "Add a service" : "Add an item"}</h3>
              <PhotoPicker label={copy.itemPhotoLabel} value={itemPhotoUrl} onChange={setItemPhotoUrl} onBusyChange={setItemPhotoBusy} />
              <label className="block">
                <span className="text-xs font-semibold text-muted">Title</span>
                <input required value={itemName} onChange={(e) => setItemName(e.target.value)} placeholder={copy.itemNamePlaceholder} className={inputCls} />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-xs font-semibold text-muted">Price (R)</span>
                  <input required type="number" min={0} step="0.01" inputMode="decimal" value={itemPriceRands} onChange={(e) => setItemPriceRands(e.target.value)} placeholder="e.g. 120" className={inputCls} />
                </label>
                <label className="block">
                  <span className="text-xs font-semibold text-muted">Pricing unit</span>
                  <select value={itemUnit} onChange={(e) => setItemUnit(e.target.value as PricingUnit)} className={inputCls}>
                    <option value="PER_ITEM">Per item</option>
                    <option value="PER_PERSON">Per person</option>
                    <option value="PER_PLATTER">Per platter</option>
                    <option value="PER_SESSION">Per session</option>
                    <option value="STARTING_FROM">Starting from</option>
                  </select>
                </label>
              </div>
              <label className="block">
                <span className="text-xs font-semibold text-muted">Category</span>
                <select
                  value={itemMarketCat}
                  onChange={(e) => {
                    setItemMarketCat(e.target.value as MarketCategorySlug | "custom");
                    setItemMarketSub("");
                  }}
                  className={inputCls}
                >
                  {categoryChoices.map((c) => (
                    <option key={c.slug} value={c.slug}>{c.label}</option>
                  ))}
                  <option value="custom">Other (type your own)</option>
                </select>
              </label>
              {itemMarketCat === "custom" && (
                <label className="block">
                  <span className="text-xs font-semibold text-muted">Your category</span>
                  <input
                    value={itemCustomCategory}
                    onChange={(e) => setItemCustomCategory(e.target.value)}
                    placeholder={isServices ? "e.g. Haircuts, Tutoring" : "e.g. Platters, Cupcakes"}
                    className={inputCls}
                  />
                </label>
              )}

              <details className="group">
                <summary className={summaryCls}>
                  <span>More options (description, duration, add-ons)</span>
                  <ChevronDown className="size-4 shrink-0 text-muted transition-transform group-open:rotate-180" aria-hidden="true" />
                </summary>
                <div className="mt-3 space-y-3">
                  <label className="block">
                    <span className="text-xs font-semibold text-muted">Description</span>
                    <textarea rows={2} value={itemDescription} onChange={(e) => setItemDescription(e.target.value)} placeholder="Describe what is included" className={inputCls} />
                  </label>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {itemMarketCat !== "custom" && (
                      <label className="block">
                        <span className="text-xs font-semibold text-muted">Subcategory (optional)</span>
                        <select aria-label="Market subcategory" value={itemMarketSub} onChange={(e) => setItemMarketSub(e.target.value)} className={inputCls}>
                          <option value="">Any subcategory</option>
                          {(marketCategory(itemMarketCat)?.subcategories ?? []).map((sub) => (
                            <option key={sub.slug} value={sub.slug}>{sub.label}</option>
                          ))}
                        </select>
                      </label>
                    )}
                    <label className="block">
                      <span className="text-xs font-semibold text-muted">Duration in min (optional)</span>
                      <input type="number" min={1} value={itemDuration} onChange={(e) => setItemDuration(e.target.value)} placeholder="e.g. 45" className={inputCls} />
                    </label>
                  </div>
                  <div className="space-y-2 rounded-xl border border-line bg-[var(--surface)] p-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-paper">Add-ons / extras (optional)</span>
                      <button
                        type="button"
                        onClick={() => setAddons((prev) => [...prev, { name: "", priceRands: "" }])}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--gold-text)]"
                      >
                        <Plus className="size-3.5" aria-hidden="true" />
                        Add extra
                      </button>
                    </div>
                    {addons.map((a, idx) => (
                      <div key={idx} className="grid grid-cols-[1fr_6rem] gap-2">
                        <input
                          aria-label={`Add-on ${idx + 1} name`}
                          value={a.name}
                          onChange={(e) => setAddons((prev) => prev.map((row, i) => (i === idx ? { ...row, name: e.target.value } : row)))}
                          placeholder="e.g. Extra cheese or House call"
                          className={inputCls + " !mt-0"}
                        />
                        <input
                          aria-label={`Add-on ${idx + 1} price`}
                          type="number"
                          min={0}
                          step="0.01"
                          value={a.priceRands}
                          onChange={(e) => setAddons((prev) => prev.map((row, i) => (i === idx ? { ...row, priceRands: e.target.value } : row)))}
                          placeholder="+R price"
                          className={inputCls + " !mt-0"}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              </details>

              <button type="submit" disabled={savingItem || itemPhotoBusy} className={emeraldBtn + " w-full sm:w-auto"}>
                <Plus className="size-4" aria-hidden="true" />
                {savingItem ? "Adding…" : isServices ? "Add a service" : "Add an item"}
              </button>
            </form>
          )}
        </section>
      )}

      {/* Tab 2: Profile */}
      {tab === "profile" && (
        <form
          onSubmit={saveShop}
          role="tabpanel"
          id="listing-panel-profile"
          aria-labelledby="listing-tab-profile"
          className="space-y-4 rounded-2xl border border-line bg-card p-4 sm:p-5"
        >
          <h2 className="font-display text-xl text-paper">{isServices ? "Service profile" : "Shop profile"}</h2>
          <label className="block">
            <span className="text-xs font-semibold text-muted">{copy.nameLabel}</span>
            <input required value={name} onChange={(e) => setName(e.target.value)} placeholder={copy.namePlaceholder} className={inputCls} />
          </label>
          {!isServices && (
            <fieldset>
              <legend className="text-xs font-semibold text-muted">{copy.typeLabel}</legend>
              <div className="mt-1.5 flex flex-wrap gap-2" role="radiogroup" aria-label="Shop type">
                {SHOP_TYPE_PILL_ORDER.filter((v) => SHOP_TYPE_OPTIONS.shops.some((o) => o.value === v)).map((v) => (
                  <button key={v} type="button" role="radio" aria-checked={shopType === v} onClick={() => setShopType(v)} className={pill(shopType === v)}>
                    {SHOP_TYPE_PILL_LABEL[v]}
                  </button>
                ))}
              </div>
            </fieldset>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs font-semibold text-muted">City</span>
              <input value={city} onChange={(e) => setCity(e.target.value)} placeholder="e.g. Pretoria" className={inputCls} />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-muted">WhatsApp / phone</span>
              <input type="tel" value={whatsappOrPhone} onChange={(e) => setWhatsappOrPhone(e.target.value)} placeholder="e.g. 082 123 4567" className={inputCls} />
            </label>
          </div>
          {bioField}
          {areasField}
          {photoFields}

          <details className="group rounded-xl" data-testid="shop-location-pin" key={pinValue.latitude != null || !!pinValue.mapsUrl ? "pinned" : "nopin"} {...(pinValue.latitude != null || pinValue.mapsUrl ? { open: true } : {})}>
            <summary className={summaryCls}>
              <span>Map pin for directions (optional)</span>
            </summary>
            <div className="mt-2">
              <LocationPinInput
                value={pinValue}
                onChange={(next) => {
                  setPinCleared(next.latitude == null && next.longitude == null && !next.mapsUrl);
                  setPinValue(next);
                }}
                label="Help customers find you"
                city={city}
              />
            </div>
          </details>

          <details className="group">
            <summary className={summaryCls}>
              <span className="inline-flex items-center gap-2">
                <Flame className="size-4 text-[var(--gold-text)]" aria-hidden="true" />
                Capacity &amp; urgent availability
              </span>
              <ChevronDown className="size-4 shrink-0 text-muted transition-transform group-open:rotate-180" aria-hidden="true" />
            </summary>
            <div className="mt-3 rounded-xl border border-line p-4">{capacityFields}</div>
          </details>

          <button type="submit" disabled={savingShop || shopPhotoBusy} className={emeraldBtn + " w-full sm:w-auto"}>
            {savingShop ? "Saving…" : copy.saveCta}
          </button>
        </form>
      )}

      {/* Tab 3: Promote */}
      {tab === "promote" && (
        <form
          onSubmit={handlePublishPost}
          role="tabpanel"
          id="listing-panel-promote"
          aria-labelledby="listing-tab-promote"
          className="space-y-3 rounded-2xl border border-line bg-card p-4 sm:p-5"
        >
          <h2 className="font-display text-xl text-paper">Post to the Home feed</h2>
          <p className="text-xs text-muted">
            Posting as {activeShop.name}. {copy.postBody}
          </p>
          <textarea
            rows={4}
            required
            aria-label="Post text"
            value={postCaption}
            onChange={(e) => setPostCaption(e.target.value)}
            placeholder={copy.postPlaceholder}
            className={inputCls}
          />
          <PhotoPicker label="Post photo (optional)" value={postImageUrl} onChange={setPostImageUrl} onBusyChange={setPostPhotoBusy} />
          <button type="submit" disabled={posting || postPhotoBusy} className={emeraldBtn + " w-full sm:w-auto"}>
            <Send className="size-4" aria-hidden="true" />
            {posting ? "Publishing…" : "Post to the Home feed"}
          </button>
        </form>
      )}

      {/* Restaurant / Lounge Table Reservations card on My Shop */}
      {!isServices && activeShop && (
        <ShopReservationsCard shopId={activeShop.id} shopName={activeShop.name} shopCity={activeShop.city} />
      )}

      <PayoutsSettlementInfo audience="listing" />

      {/* Gentle bridge to Event Crew (Gigs): paid organiser shifts, separate from your public Services storefront. */}
      {isServices && (
        <aside
          data-testid="services-crew-bridge"
          aria-label="Event Crew (Gigs)"
          className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-xl border border-line bg-[var(--surface)] px-3.5 py-2.5 text-xs text-muted"
        >
          <span className="inline-flex items-center gap-2">
            <BriefcaseBusiness className="size-4 shrink-0 text-[var(--gold-text)]" aria-hidden="true" />
            Also open to working paid event shifts?
          </span>
          <Link href="/jobs" className="font-semibold text-[var(--gold-text)] hover:underline">
            Join the Event Crew roster →
          </Link>
        </aside>
      )}
    </div>
  );
}
