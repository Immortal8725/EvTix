"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, Flame, Plus, Send, Store, Trash2 } from "lucide-react";
import { getToken } from "@/lib/api";
import { PhotoPicker } from "@/components/photo-picker";
import {
  addShopItem,
  createShop,
  createSocialPost,
  deleteShopItem,
  fetchMyShops,
  formatZar,
  pricingUnitLabel,
  shopTypeLabel,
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

type AddonDraft = { name: string; priceRands: string };

export default function ManageShopPage() {
  const [signedIn, setSignedIn] = useState(false);
  const [shops, setShops] = useState<ShopSummary[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  // Shop form
  const [name, setName] = useState("");
  const [shopType, setShopType] = useState<ShopType>("CATERING");
  const [bio, setBio] = useState("");
  const [city, setCity] = useState("");
  const [serviceAreas, setServiceAreas] = useState("");
  const [whatsappOrPhone, setWhatsappOrPhone] = useState("");
  const [minGuests, setMinGuests] = useState("");
  const [maxGuests, setMaxGuests] = useState("");
  const [leadTimeHours, setLeadTimeHours] = useState("");
  const [urgentAvailable, setUrgentAvailable] = useState(false);
  const [urgentMaxGuests, setUrgentMaxGuests] = useState("");
  const [urgentLeadTimeHours, setUrgentLeadTimeHours] = useState("");
  const [savingShop, setSavingShop] = useState(false);
  const [logoUrl, setLogoUrl] = useState("");
  const [coverUrl, setCoverUrl] = useState("");
  const [shopPhotoBusy, setShopPhotoBusy] = useState(false);

  // New item form
  const [itemCategory, setItemCategory] = useState("Menu");
  // Market taxonomy picker for new items; "custom" falls back to free text.
  const [itemMarketCat, setItemMarketCat] = useState<MarketCategorySlug | "custom">("catering");
  const [itemMarketSub, setItemMarketSub] = useState("");
  const [itemCustomCategory, setItemCustomCategory] = useState("");
  const [itemName, setItemName] = useState("");
  const [itemDescription, setItemDescription] = useState("");
  const [itemPriceRands, setItemPriceRands] = useState("");
  const [itemUnit, setItemUnit] = useState<PricingUnit>("PER_ITEM");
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

  const hydrateForm = useCallback((shop: ShopSummary | null) => {
    if (!shop) {
      setName("");
      setShopType("CATERING");
      setBio("");
      setCity("");
      setServiceAreas("");
      setWhatsappOrPhone("");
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
    setShopType(shop.shopType || "FOOD_MENU");
    setItemMarketCat(defaultMarketCategoryForShopType(shop.shopType));
    setItemMarketSub("");
    setBio(shop.bio || "");
    setCity(shop.city || "");
    setServiceAreas(shop.serviceAreas || "");
    setWhatsappOrPhone(shop.whatsappOrPhone || "");
    setMinGuests(shop.minGuests != null ? String(shop.minGuests) : "");
    setMaxGuests(shop.maxGuests != null ? String(shop.maxGuests) : "");
    setLeadTimeHours(shop.leadTimeHours != null ? String(shop.leadTimeHours) : "");
    setUrgentAvailable(!!shop.urgentAvailable);
    setUrgentMaxGuests(shop.urgentMaxGuests != null ? String(shop.urgentMaxGuests) : "");
    setUrgentLeadTimeHours(shop.urgentLeadTimeHours != null ? String(shop.urgentLeadTimeHours) : "");
    setLogoUrl(shop.logoUrl || "");
    setCoverUrl(shop.coverUrl || "");
  }, []);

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
      setShops(res.shops || []);
      if (res.shops && res.shops.length > 0) {
        const chosen = res.shops[0];
        setActiveId(chosen.id);
        hydrateForm(chosen);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load your shop.");
    } finally {
      setLoading(false);
    }
  }, [hydrateForm]);

  useEffect(() => {
    void load();
  }, [load]);

  async function saveShop(e: React.FormEvent) {
    e.preventDefault();
    setSavingShop(true);
    setError("");
    setNotice("");
    const payload = {
      name,
      shopType,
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
    };
    try {
      if (activeShop) {
        await updateShop(activeShop.id, payload);
        setNotice("Shop details updated.");
      } else {
        await createShop(payload);
        setNotice("Your Shop role is now live on Azantix!");
      }
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save shop.");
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
      setNotice("Item added to your menu / price list.");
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
      setNotice("Item removed.");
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
      setNotice("Published to the Azantix Posts feed with your Shop badge.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not publish post.");
    } finally {
      setPosting(false);
    }
  }

  if (loading) {
    return <div className="mx-auto max-w-3xl py-10 text-sm text-muted">Loading your Shop workspace…</div>;
  }

  if (!signedIn) {
    return (
      <div className="mx-auto max-w-xl space-y-4 rounded-2xl border border-line bg-card p-6 text-center">
        <Store className="mx-auto size-8 text-[var(--gold-text)]" aria-hidden="true" />
        <h1 className="font-display text-2xl text-paper">Open your Shop on Azantix</h1>
        <p className="text-sm text-muted">
          Sign in to activate the Shop role, list your food menu or service price list, enable urgent catering readiness, and post updates.
        </p>
        <Link
          href="/login?next=/shops/manage"
          className="inline-flex min-h-10 items-center rounded-xl bg-action px-5 text-sm font-semibold text-action-fg hover:bg-action-hover"
        >
          Sign in to continue
        </Link>
      </div>
    );
  }

  const inputCls =
    "mt-1 w-full rounded-xl border border-line bg-input px-3 py-2.5 text-sm text-paper placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-gold";

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link href="/shops" className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-paper">
          <ArrowLeft className="size-4" aria-hidden="true" />
          Back to Shops
        </Link>
        {activeShop && (
          <Link
            href={`/shops/${encodeURIComponent(activeShop.slug)}`}
            className="text-sm font-semibold text-[var(--gold-text)] hover:underline"
          >
            View live storefront →
          </Link>
        )}
      </div>

      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-[var(--gold-text)]">Shop Role</p>
        <h1 className="font-display text-3xl text-paper">
          {activeShop ? `Manage ${activeShop.name}` : "Activate your Shop Role"}
        </h1>
        <p className="mt-1 text-sm text-muted">
          Choose Food &amp; Menu, Catering, Services &amp; Skills (barber, salon, tailoring), or Products.
        </p>
      </div>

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

      {/* Shop profile form */}
      <form onSubmit={saveShop} className="space-y-4 rounded-2xl border border-line bg-card p-5">
        <h2 className="font-display text-xl text-paper">1. Shop Profile &amp; Catering Capacity</h2>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="text-xs font-semibold text-muted">Shop or business name</span>
            <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Kasi Flame Catering" className={inputCls} />
          </label>

          <label className="block">
            <span className="text-xs font-semibold text-muted">Shop mode</span>
            <select value={shopType} onChange={(e) => setShopType(e.target.value as ShopType)} className={inputCls}>
              <option value="CATERING">Catering (events &amp; bulk)</option>
              <option value="FOOD_MENU">Food &amp; Menu (kitchen / stall)</option>
              <option value="SERVICES">Services &amp; Skills (barber, salon, sewing…)</option>
              <option value="PRODUCTS">Products &amp; Merch</option>
            </select>
          </label>
        </div>

        <div className="grid gap-4 sm:grid-cols-[auto_1fr]">
          <PhotoPicker
            label="Shop logo"
            hint="Square works best"
            preview="square"
            value={logoUrl}
            onChange={setLogoUrl}
            onBusyChange={setShopPhotoBusy}
          />
          <PhotoPicker
            label="Cover photo"
            hint="Wide photo for your storefront"
            value={coverUrl}
            onChange={setCoverUrl}
            onBusyChange={setShopPhotoBusy}
          />
        </div>

        <label className="block">
          <span className="text-xs font-semibold text-muted">About your shop / service definition</span>
          <textarea rows={3} value={bio} onChange={(e) => setBio(e.target.value)} placeholder="What do you make or offer, and what sets you apart?" className={inputCls} />
        </label>

        <div className="grid gap-3 sm:grid-cols-3">
          <label className="block">
            <span className="text-xs font-semibold text-muted">Main city</span>
            <input value={city} onChange={(e) => setCity(e.target.value)} placeholder="e.g. Pretoria" className={inputCls} />
          </label>
          <label className="block sm:col-span-2">
            <span className="text-xs font-semibold text-muted">Surrounding areas covered</span>
            <input value={serviceAreas} onChange={(e) => setServiceAreas(e.target.value)} placeholder="e.g. Hatfield, Sunnyside, Centurion, Midrand" className={inputCls} />
          </label>
        </div>

        <label className="block">
          <span className="text-xs font-semibold text-muted">WhatsApp or business phone (for order inquiries)</span>
          <input value={whatsappOrPhone} onChange={(e) => setWhatsappOrPhone(e.target.value)} placeholder="e.g. 082 123 4567" className={inputCls} />
        </label>

        {/* Catering & Urgent Backup section */}
        <div className="rounded-xl border border-gold/30 bg-[var(--surface)] p-4 space-y-3">
          <div className="flex items-center gap-2">
            <Flame className="size-4 text-[var(--gold-text)]" aria-hidden="true" />
            <h3 className="text-sm font-bold text-paper">Catering &amp; Bulk Turnaround (optional)</h3>
          </div>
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
              <span className="text-xs font-semibold text-muted">Standard notice (hours)</span>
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
            Available for urgent backup catering (e.g. 300 guests in 3 hours)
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

        <button
          type="submit"
          disabled={savingShop || shopPhotoBusy}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-action px-5 text-sm font-semibold text-action-fg hover:bg-action-hover disabled:opacity-60"
        >
          {savingShop ? "Saving…" : activeShop ? "Save shop changes" : "Activate Shop Role"}
        </button>
      </form>

      {/* Menu / Price List Manager */}
      {activeShop && (
        <section className="space-y-4 rounded-2xl border border-line bg-card p-5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl text-paper">
              2. {activeShop.shopType === "SERVICES" ? "Service Price List & Extras" : "Menu Items & Add-ons"}
            </h2>
            <span className="text-xs font-semibold text-muted">{shopTypeLabel(activeShop.shopType)}</span>
          </div>

          {(activeShop.items ?? []).length > 0 && (
            <div className="space-y-2">
              {(activeShop.items ?? []).map((item) => (
                <div key={item.id} className="flex items-center justify-between gap-3 rounded-xl border border-line bg-[var(--surface)] p-3">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[var(--gold-text)]">{item.category}</div>
                    <div className="text-sm font-bold text-paper">{item.name}</div>
                    <div className="text-xs text-muted">
                      {formatZar(item.priceCents)} {pricingUnitLabel(item.pricingUnit)}
                      {item.durationMinutes ? ` · ${item.durationMinutes} min` : ""}
                      {item.addons.length > 0 ? ` · ${item.addons.length} add-ons` : ""}
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label={`Remove ${item.name}`}
                    onClick={() => handleDeleteItem(item.id)}
                    className="inline-flex size-9 items-center justify-center rounded-lg border border-line text-muted hover:border-danger hover:text-danger"
                  >
                    <Trash2 className="size-4" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <form onSubmit={handleAddItem} className="space-y-3 border-t border-line pt-4">
            <h3 className="text-sm font-bold text-paper">Add new item or service</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="block">
                <span className="text-xs font-semibold text-muted">Market category</span>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    aria-label="Market category"
                    value={itemMarketCat}
                    onChange={(e) => {
                      setItemMarketCat(e.target.value as MarketCategorySlug | "custom");
                      setItemMarketSub("");
                    }}
                    className={inputCls}
                  >
                    {SHOP_MARKET_CATEGORIES.map((c) => (
                      <option key={c.slug} value={c.slug}>{c.label}</option>
                    ))}
                    <option value="custom">Other (type your own)</option>
                  </select>
                  {itemMarketCat === "custom" ? (
                    <input
                      aria-label="Custom category"
                      value={itemCustomCategory}
                      onChange={(e) => setItemCustomCategory(e.target.value)}
                      placeholder="e.g. Platters, Haircuts"
                      className={inputCls}
                    />
                  ) : (
                    <select
                      aria-label="Market subcategory"
                      value={itemMarketSub}
                      onChange={(e) => setItemMarketSub(e.target.value)}
                      className={inputCls}
                    >
                      <option value="">Any subcategory</option>
                      {(marketCategory(itemMarketCat)?.subcategories ?? []).map((sub) => (
                        <option key={sub.slug} value={sub.slug}>{sub.label}</option>
                      ))}
                    </select>
                  )}
                </div>
                <span className="mt-1 block text-[11px] text-muted">Helps explorers find this item in the right Azantix Market category.</span>
              </div>
              <label className="block">
                <span className="text-xs font-semibold text-muted">Item or service name</span>
                <input required value={itemName} onChange={(e) => setItemName(e.target.value)} placeholder="e.g. Shisanyama Buffet or Skin Fade" className={inputCls} />
              </label>
            </div>
            <PhotoPicker
              label={activeShop.shopType === "SERVICES" ? "Service photo (optional)" : "Menu / item photo (optional)"}
              value={itemPhotoUrl}
              onChange={setItemPhotoUrl}
              onBusyChange={setItemPhotoBusy}
            />
            <label className="block">
              <span className="text-xs font-semibold text-muted">Definition / description</span>
              <textarea rows={2} value={itemDescription} onChange={(e) => setItemDescription(e.target.value)} placeholder="Describe what is included" className={inputCls} />
            </label>
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="block">
                <span className="text-xs font-semibold text-muted">Price (ZAR)</span>
                <input required type="number" min={0} step="0.01" value={itemPriceRands} onChange={(e) => setItemPriceRands(e.target.value)} placeholder="e.g. 120" className={inputCls} />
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
              <label className="block">
                <span className="text-xs font-semibold text-muted">Duration in min (optional)</span>
                <input type="number" min={1} value={itemDuration} onChange={(e) => setItemDuration(e.target.value)} placeholder="e.g. 45" className={inputCls} />
              </label>
            </div>

            <div className="space-y-2 rounded-xl border border-line bg-[var(--surface)] p-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-paper">Customisable add-ons / extras (optional)</span>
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
                <div key={idx} className="grid gap-2 sm:grid-cols-3">
                  <input
                    value={a.name}
                    onChange={(e) => setAddons((prev) => prev.map((row, i) => (i === idx ? { ...row, name: e.target.value } : row)))}
                    placeholder="e.g. Extra cheese or House call"
                    className={inputCls + " sm:col-span-2 !mt-0"}
                  />
                  <input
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

            <button
              type="submit"
              disabled={savingItem || itemPhotoBusy}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-action px-4 text-sm font-semibold text-action-fg hover:bg-action-hover disabled:opacity-60"
            >
              <Plus className="size-4" aria-hidden="true" />
              {savingItem ? "Adding…" : "Add to menu / price list"}
            </button>
          </form>
        </section>
      )}

      {/* Publish Post as Shop */}
      {activeShop && (
        <form onSubmit={handlePublishPost} className="space-y-3 rounded-2xl border border-line bg-card p-5">
          <h2 className="font-display text-xl text-paper">3. Publish a Post as {activeShop.name}</h2>
          <p className="text-xs text-muted">
            Your name and shop link appear automatically with a subtle role badge in the Azantix Posts feed.
          </p>
          <textarea
            rows={3}
            required
            value={postCaption}
            onChange={(e) => setPostCaption(e.target.value)}
            placeholder="Share today's specials, menu photos, or urgent catering availability…"
            className={inputCls}
          />
          <PhotoPicker
            label="Post photo (optional)"
            value={postImageUrl}
            onChange={setPostImageUrl}
            onBusyChange={setPostPhotoBusy}
          />
          <button
            type="submit"
            disabled={posting || postPhotoBusy}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-action px-4 text-sm font-semibold text-action-fg hover:bg-action-hover disabled:opacity-60"
          >
            <Send className="size-4" aria-hidden="true" />
            {posting ? "Publishing…" : "Publish Shop Post"}
          </button>
        </form>
      )}
    </div>
  );
}
