"use client";

import { InfiniteList } from "@/components/infinite-list";
import { WallPostCard } from "@/components/wall-post-card";
import { messageSellerHref } from "@/lib/market-grid";
import { isServiceProfile, managePathForProfile } from "@/lib/listing-modes";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  Flame,
  MapPin,
  MessageCircle,
  Plus,
  Minus,
  Repeat2,
  Share2,
  Star,
  Store,
  Users,
  UtensilsCrossed,
} from "lucide-react";
import { getToken, getUser } from "@/lib/api";
import { RepostModal, ShareItemModal, type RepostTarget } from "@/components/repost-share-modals";
import { PhotoPicker } from "@/components/photo-picker";
import { ShopSaveButton } from "@/components/shop-save-button";
import { GetDirectionsLink } from "@/components/get-directions-link";
import { VerifiedBadge } from "@/components/verified-badge";
import { BookingRequestModal } from "@/components/booking-request-modal";
import { RestaurantReservationModal } from "@/components/restaurant-reservation-modal";
import { fetchShopReservations, type RsvpShopResponse } from "@/lib/rsvp";
import {
  buildWhatsAppInquiryUrl,
  calculateItemTotalCents,
  fetchMyShops,
  fetchShopDetail,
  formatZar,
  PREVIEW_SAMPLE_DETAIL,
  pricingUnitLabel,
  rateShop,
  isSafeReviewPhotoUrl,
  shopTypeLabel,
  urgentBadgeText,
  type ShopAddon,
  type ShopDetailResponse,
  type ShopItem,
  type ShopSummary,
} from "@/lib/shops";

type Tab = "menu" | "posts" | "ratings";

function MenuItemCard({ item, shopName, phone, sellerHandle, onRequestQuote }: { item: ShopItem; shopName: string; phone?: string | null; sellerHandle?: string | null; onRequestQuote?: (item: ShopItem) => void }) {
  const [selected, setSelected] = useState<string[]>([]);
  const [qty, setQty] = useState(1);

  const chosenAddons = useMemo<ShopAddon[]>(
    () => (item.addons || []).filter((a) => selected.includes(a.name)),
    [item.addons, selected],
  );
  const totalCents = useMemo(
    () => calculateItemTotalCents(item.priceCents, chosenAddons, qty),
    [item.priceCents, chosenAddons, qty],
  );

  function toggleAddon(name: string) {
    setSelected((prev) => (prev.includes(name) ? prev.filter((x) => x !== name) : [...prev, name]));
  }

  const inquiryText = useMemo(() => {
    const addonPart =
      chosenAddons.length > 0
        ? " with add-ons: " + chosenAddons.map((a) => `${a.name} (+${formatZar(a.priceCents)})`).join(", ")
        : "";
    return `Hi ${shopName}, I found you on Azantix! I'd like to enquire about ${qty}x ${item.name}${addonPart} — estimated total ${formatZar(totalCents)}.`;
  }, [shopName, qty, item.name, chosenAddons, totalCents]);

  const waUrl = buildWhatsAppInquiryUrl(phone, inquiryText);

  return (
    <div className="rounded-2xl border border-line bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="text-base font-bold text-paper">{item.name}</h4>
            {item.durationMinutes ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-line bg-[var(--surface)] px-2 py-0.5 text-[11px] font-semibold text-muted">
                <Clock className="size-3" aria-hidden="true" />
                {item.durationMinutes} min
              </span>
            ) : null}
          </div>
          {item.description && <p className="mt-1 text-sm text-muted">{item.description}</p>}
        </div>
        <div className="text-right">
          <div className="text-lg font-bold text-[var(--gold-text)]">{formatZar(item.priceCents)}</div>
          <div className="text-[11px] font-medium text-muted">{pricingUnitLabel(item.pricingUnit)}</div>
        </div>
      </div>

      {item.addons && item.addons.length > 0 && (
        <div className="mt-3 rounded-xl border border-line bg-[var(--surface)] p-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">Customise add-ons &amp; extras</p>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {item.addons.map((addon) => {
              const checked = selected.includes(addon.name);
              return (
                <label
                  key={addon.name}
                  className={
                    "flex cursor-pointer items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors " +
                    (checked ? "border-gold bg-gold/10 text-paper" : "border-line bg-card text-paper hover:border-gold/60")
                  }
                >
                  <span className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleAddon(addon.name)}
                      className="size-4 accent-[var(--gold)]"
                    />
                    {addon.name}
                  </span>
                  <span className="shrink-0 font-semibold text-[var(--gold-text)]">
                    {addon.priceCents > 0 ? "+" + formatZar(addon.priceCents) : "Included"}
                  </span>
                </label>
              );
            })}
          </div>
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-muted">Qty</span>
          <button
            type="button"
            aria-label="Decrease quantity"
            onClick={() => setQty((q) => Math.max(1, q - 1))}
            className="inline-flex size-8 items-center justify-center rounded-lg border border-line bg-[var(--surface)] text-paper hover:border-gold"
          >
            <Minus className="size-3.5" aria-hidden="true" />
          </button>
          <span className="min-w-6 text-center text-sm font-bold text-paper">{qty}</span>
          <button
            type="button"
            aria-label="Increase quantity"
            onClick={() => setQty((q) => q + 1)}
            className="inline-flex size-8 items-center justify-center rounded-lg border border-line bg-[var(--surface)] text-paper hover:border-gold"
          >
            <Plus className="size-3.5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex items-center gap-3">
          <div className="text-right">
            <span className="block text-[11px] text-muted">Estimated total</span>
            <span className="text-sm font-bold text-paper">{formatZar(totalCents)}</span>
          </div>
          {onRequestQuote && (
            <button
              type="button"
              onClick={() => onRequestQuote(item)}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-action px-3.5 text-xs font-semibold text-action-fg hover:bg-action-hover"
            >
              <Calendar className="size-3.5" aria-hidden="true" />
              Request a quote
            </button>
          )}
          {waUrl ? (
            <a
              href={waUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-line bg-[var(--surface)] px-3 text-xs font-semibold text-paper hover:border-gold"
            >
              <MessageCircle className="size-3.5" aria-hidden="true" />
              WhatsApp
            </a>
          ) : (
            <Link
              href={messageSellerHref(sellerHandle, item.name || shopName)}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-line bg-[var(--surface)] px-3 text-xs font-semibold text-paper hover:border-gold"
            >
              <MessageCircle className="size-3.5" aria-hidden="true" />
              Message
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}

export function ShopStorefront({ slug }: { slug: string }) {
  const searchParams = useSearchParams();
  const isPreview = searchParams.get("preview") === "sample";

  const [detail, setDetail] = useState<ShopDetailResponse | null>(isPreview ? PREVIEW_SAMPLE_DETAIL : null);
  const [loading, setLoading] = useState(!isPreview);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<Tab>("menu");

  // Rating form state
  const [stars, setStars] = useState(5);
  const [comment, setComment] = useState("");
  const [onTime, setOnTime] = useState(true);
  const [savingRating, setSavingRating] = useState(false);
  const [ratingMsg, setRatingMsg] = useState("");
  const [repostTarget, setRepostTarget] = useState<RepostTarget | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [quoteOpen, setQuoteOpen] = useState(searchParams.get("quote") === "1");
  const [reservations, setReservations] = useState<RsvpShopResponse | null>(null);
  const [reserveOpen, setReserveOpen] = useState(false);
  const [quoteItem, setQuoteItem] = useState<ShopItem | null>(null);
  const [myShops, setMyShops] = useState<ShopSummary[]>([]);
  const [reviewPhoto, setReviewPhoto] = useState("");
  const [reviewPhotoBusy, setReviewPhotoBusy] = useState(false);
  const [savedOverride, setSavedOverride] = useState<boolean | null>(null);

  useEffect(() => {
    if (!isPreview && getToken()) {
      fetchMyShops().then((r) => setMyShops(r.shops || [])).catch(() => {});
    }
  }, [isPreview]);

  const load = useCallback(async () => {
    if (isPreview) {
      setDetail(PREVIEW_SAMPLE_DETAIL);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const data = await fetchShopDetail(slug);
      setDetail(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load this shop.");
    } finally {
      setLoading(false);
    }
  }, [slug, isPreview]);

  useEffect(() => {
    void load();
  }, [load]);

  const shopId = detail?.shop?.id;
  useEffect(() => {
    if (!shopId) return;
    let active = true;
    fetchShopReservations(shopId)
      .then((res) => {
        if (active) setReservations(res);
      })
      .catch(() => {
        if (active) setReservations(null);
      });
    return () => {
      active = false;
    };
  }, [shopId]);

  // Pre-fill the review form with the signed-in reviewer's existing review so updating it keeps their photo.
  const myReview = useMemo(() => {
    const me = typeof window !== "undefined" ? getUser() : null;
    if (!me || !detail) return null;
    return detail.ratings.find((r) => r.userId === me.id) ?? null;
  }, [detail]);
  const [prefilled, setPrefilled] = useState(false);
  useEffect(() => {
    if (prefilled || !myReview) return;
    setStars(myReview.stars || 5);
    setComment(myReview.comment || "");
    setOnTime(Boolean(myReview.onTimeVerified));
    setReviewPhoto(myReview.photoUrl || "");
    setPrefilled(true);
  }, [myReview, prefilled]);

  const groupedItems = useMemo(() => {
    const map = new Map<string, ShopItem[]>();
    for (const item of detail?.items ?? []) {
      const cat = item.category || "General";
      const list = map.get(cat) ?? [];
      list.push(item);
      map.set(cat, list);
    }
    return Array.from(map.entries());
  }, [detail]);

  async function submitRating(e: React.FormEvent) {
    e.preventDefault();
    if (!detail || isPreview) return;
    if (!getToken()) {
      setRatingMsg("Sign in to leave a rating for this shop.");
      return;
    }
    setSavingRating(true);
    setRatingMsg("");
    try {
      // The form is pre-filled with the reviewer's existing photo, so "" means they removed it.
      const res = await rateShop(detail.shop.id, { stars, comment, onTimeVerified: onTime, photoUrl: reviewPhoto || "" });
      setDetail({
        ...detail,
        shop: { ...detail.shop, ratingAvg: res.ratingAvg, ratingCount: res.ratingCount },
        ratings: res.ratings,
      });
      setComment("");
      setRatingMsg("Thanks! Your review has been saved.");
    } catch (err) {
      setRatingMsg(err instanceof Error ? err.message : "Could not save rating.");
    } finally {
      setSavingRating(false);
    }
  }

  if (loading) {
    return <div className="mx-auto max-w-4xl py-10 text-sm text-muted">Loading shop storefront…</div>;
  }
  if (error || !detail) {
    return (
      <div className="mx-auto max-w-3xl space-y-4 py-8">
        <Link href="/shops" className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--gold-text)]">
          <ArrowLeft className="size-4" aria-hidden="true" />
          Back to Shops
        </Link>
        <div className="rounded-2xl border border-line bg-card p-6 text-sm text-muted">
          {error || "This shop could not be found."}
        </div>
      </div>
    );
  }

  const { shop, items, ratings, posts, isOwner } = detail;
  const urgentText = urgentBadgeText(shop);
  const directWa = buildWhatsAppInquiryUrl(
    shop.whatsappOrPhone,
    `Hi ${shop.name}, I saw your storefront on Azantix and would like to enquire.`,
  );

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div className="flex items-center justify-between gap-2">
        <Link
          href={isServiceProfile(shop) ? "/services" : isPreview ? "/shops?preview=sample" : "/shops"}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-paper"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          {isServiceProfile(shop) ? "All Services & Skills" : "All Shops & Catering"}
        </Link>
        {isOwner && (
          <Link
            href={managePathForProfile(shop)}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-gold bg-gold/10 px-3 text-xs font-semibold text-[var(--gold-text)]"
          >
            <Store className="size-3.5" aria-hidden="true" />
            {isServiceProfile(shop) ? "Manage Services" : "Manage Shop"}
          </Link>
        )}
      </div>

      {/* Hero card */}
      <section className="rounded-2xl border border-line bg-card p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full border border-gold/40 bg-gold/10 px-2.5 py-0.5 text-xs font-semibold text-[var(--gold-text)]">
                {shopTypeLabel(shop.shopType)}
              </span>
              {shop.isPreviewSample && (
                <span className="rounded-full border border-line bg-[var(--surface)] px-2.5 py-0.5 text-xs font-semibold text-muted">
                  Preview sample
                </span>
              )}
              {shop.ownerHandle && (
                <Link href={`/u/${encodeURIComponent(shop.ownerHandle)}`} className="text-xs font-semibold text-muted hover:text-paper">
                  @{shop.ownerHandle}
                </Link>
              )}
            </div>
            <h1 className="mt-2 flex flex-wrap items-center gap-2 font-display text-3xl text-paper">
              {shop.name}
              <VerifiedBadge verified={shop.isVerified} className="text-xs" />
            </h1>
            <p className="mt-1.5 text-sm text-muted">{shop.bio}</p>

            <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-muted">
              <span className="inline-flex items-center gap-1 font-semibold text-paper">
                <Star className="size-4 fill-[var(--gold)] text-[var(--gold)]" aria-hidden="true" />
                {Number(shop.ratingAvg || 0).toFixed(1)} ({shop.ratingCount || 0} ratings)
              </span>
              <span className="inline-flex items-center gap-1">
                <MapPin className="size-3.5 text-[var(--gold-text)]" aria-hidden="true" />
                {shop.city || "South Africa"}
                {shop.serviceAreas ? ` · Serves ${shop.serviceAreas}` : ""}
              </span>
            </div>
            <div className="mt-3">
              <GetDirectionsLink
                latitude={shop.latitude}
                longitude={shop.longitude}
                mapsUrl={shop.mapsUrl}
                venue={shop.name}
                city={shop.city}
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <ShopSaveButton
              shopId={shop.id}
              shopName={shop.name}
              saved={savedOverride ?? shop.savedByMe === true}
              saveCount={shop.saveCount}
              variant="labelled"
              preview={isPreview}
              onChange={(res) => {
                setSavedOverride(res.saved);
                setDetail((prev) =>
                  prev ? { ...prev, shop: { ...prev.shop, savedByMe: res.saved, saveCount: res.saveCount } } : prev,
                );
              }}
            />
            <button
              type="button"
              onClick={() =>
                setRepostTarget({
                  kind: "shop",
                  id: shop.id,
                  title: shop.name,
                  subtitle: `${shopTypeLabel(shop.shopType)} · ${shop.city || "South Africa"}`,
                })
              }
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-line bg-[var(--surface)] px-3.5 text-sm font-semibold text-paper hover:border-gold"
            >
              <Repeat2 className="size-4 text-[var(--gold-text)]" aria-hidden="true" />
              Repost to Wall
            </button>
            <button
              type="button"
              onClick={() => setShareOpen(true)}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-line bg-[var(--surface)] px-3.5 text-sm font-semibold text-paper hover:border-gold"
            >
              <Share2 className="size-4" aria-hidden="true" />
              Share
            </button>
            {reservations?.enabled && (
              <button
                type="button"
                onClick={() => setReserveOpen(true)}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-action px-4 text-sm font-semibold text-action-fg hover:bg-action-hover"
              >
                <UtensilsCrossed className="size-4" aria-hidden="true" />
                Reserve a table
              </button>
            )}
            {(!isOwner || isPreview) && (
              <button
                type="button"
                onClick={() => {
                  setQuoteItem(null);
                  setQuoteOpen(true);
                }}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-action px-4 text-sm font-semibold text-action-fg hover:bg-action-hover"
              >
                <Calendar className="size-4" aria-hidden="true" />
                Request a quote
              </button>
            )}
            {directWa ? (
              <a
                href={directWa}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-line bg-[var(--surface)] px-4 text-sm font-semibold text-paper hover:border-gold"
              >
                <MessageCircle className="size-4 text-[var(--gold-text)]" aria-hidden="true" />
                {isServiceProfile(shop) ? "WhatsApp" : "WhatsApp Shop"}
              </a>
            ) : (
              <Link
                href={messageSellerHref(shop.ownerHandle, shop.name)}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-line bg-[var(--surface)] px-4 text-sm font-semibold text-paper hover:border-gold"
              >
                <MessageCircle className="size-4 text-[var(--gold-text)]" aria-hidden="true" />
                Message Seller
              </Link>
            )}
          </div>
        </div>

        {/* Catering & Capacity Card */}
        {(shop.maxGuests || shop.leadTimeHours || shop.urgentAvailable) && (
          <div className="mt-4 grid gap-3 rounded-xl border border-gold/30 bg-[var(--surface)] p-3.5 sm:grid-cols-2">
            <div className="flex items-start gap-2.5">
              <Users className="mt-0.5 size-4 shrink-0 text-[var(--gold-text)]" aria-hidden="true" />
              <div>
                <div className="text-xs font-bold text-paper">Standard Catering &amp; Bulk Capacity</div>
                <p className="text-xs text-muted">
                  {shop.minGuests || 1} – {shop.maxGuests || "Flexible"} guests
                  {shop.leadTimeHours ? ` · ${shop.leadTimeHours}h standard notice` : ""}
                </p>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <Flame className="mt-0.5 size-4 shrink-0 text-[var(--gold-text)]" aria-hidden="true" />
              <div>
                <div className="text-xs font-bold text-paper">Urgent Backup Readiness</div>
                <p className="text-xs text-[var(--gold-text)] font-semibold">
                  {urgentText || "Standard notice required"}
                </p>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Tabs */}
      <div role="tablist" className="grid grid-cols-3 rounded-xl bg-[var(--surface)] p-1">
        {(
          [
            ["menu", shop.shopType === "SERVICES" ? `Price List (${items.length})` : `Menu (${items.length})`],
            ["posts", `Posts (${posts.length})`],
            ["ratings", `Ratings (${shop.ratingCount || ratings.length})`],
          ] as [Tab, string][]
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={
              "min-h-10 rounded-lg text-sm font-semibold transition-colors " +
              (tab === key ? "bg-gold text-ink" : "text-muted hover:text-paper")
            }
          >
            {label}
          </button>
        ))}
      </div>

      {/* Menu / Price List */}
      {tab === "menu" && (
        <div className="space-y-5">
          {groupedItems.length === 0 ? (
            <div className="rounded-2xl border border-line bg-card p-6 text-center text-sm text-muted">
              No menu or service items listed yet.
            </div>
          ) : (
            groupedItems.map(([category, catItems]) => (
              <section key={category} className="space-y-3">
                <h3 className="font-display text-xl text-paper">{category}</h3>
                <div className="space-y-3">
                  <InfiniteList>
                    {catItems.map((item) => (
                    <MenuItemCard
                      key={item.id}
                      item={item}
                      shopName={shop.name}
                      phone={shop.whatsappOrPhone}
                      sellerHandle={shop.ownerHandle}
                      onRequestQuote={
                        !isOwner || isPreview
                          ? (picked) => {
                              setQuoteItem(picked);
                              setQuoteOpen(true);
                            }
                          : undefined
                      }
                    />
                  ))}
                  </InfiniteList>
                </div>
              </section>
            ))
          )}
        </div>
      )}

      {/* Shop Posts */}
      {tab === "posts" && (
        <div className="space-y-3">
          {posts.length === 0 ? (
            <div className="rounded-2xl border border-line bg-card p-6 text-center text-sm text-muted">
              No posts from this shop yet.
            </div>
          ) : (
            posts.map((post) => (
              <WallPostCard key={post.id} post={post} preview={isPreview} />
            ))
          )}
        </div>
      )}

      {/* Ratings */}
      {tab === "ratings" && (
        <div className="space-y-4">
          {!isOwner && (
            <form onSubmit={submitRating} className="rounded-2xl border border-line bg-card p-4 space-y-3">
              <h3 className="text-base font-bold text-paper">Rate {shop.name}</h3>
              <div className="flex items-center gap-1.5">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    aria-label={`${n} stars`}
                    onClick={() => setStars(n)}
                    className="p-1"
                  >
                    <Star
                      className={"size-6 " + (n <= stars ? "fill-[var(--gold)] text-[var(--gold)]" : "text-muted")}
                    />
                  </button>
                ))}
                <span className="ml-2 text-xs font-semibold text-muted">{stars} / 5</span>
              </div>
              <textarea
                rows={3}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="How was the food, service, or turnaround time?"
                className="w-full rounded-xl border border-line bg-input p-3 text-sm text-paper placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-gold"
              />
              <PhotoPicker
                value={reviewPhoto}
                onChange={setReviewPhoto}
                label="Add photo (optional)"
                hint="Show off the food, setup or finished work — take a photo or choose one from your gallery."
                onBusyChange={setReviewPhotoBusy}
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-paper">
                  <input
                    type="checkbox"
                    checked={onTime}
                    onChange={(e) => setOnTime(e.target.checked)}
                    className="size-4 accent-[var(--gold)]"
                  />
                  On-time &amp; reliable delivery/service
                </label>
                <button
                  type="submit"
                  disabled={savingRating || reviewPhotoBusy}
                  className="inline-flex min-h-9 items-center rounded-xl bg-action px-4 text-xs font-semibold text-action-fg hover:bg-action-hover disabled:opacity-60"
                >
                  {savingRating ? "Saving…" : reviewPhotoBusy ? "Uploading photo…" : "Submit review"}
                </button>
              </div>
              {ratingMsg && <p className="text-xs font-semibold text-[var(--gold-text)]">{ratingMsg}</p>}
            </form>
          )}

          {ratings.length === 0 ? (
            <div className="rounded-2xl border border-line bg-card p-6 text-center text-sm text-muted">
              No ratings yet. Be the first to review {shop.name}.
            </div>
          ) : (
            ratings.map((r) => (
              <div key={r.id} className="rounded-2xl border border-line bg-card p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-paper">{r.reviewerName || "Azantix member"}</span>
                    {r.reviewerHandle && <span className="text-xs text-muted">@{r.reviewerHandle}</span>}
                  </div>
                  <div className="flex items-center gap-2">
                    {r.onTimeVerified && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-gold/40 bg-gold/10 px-2 py-0.5 text-[11px] font-semibold text-[var(--gold-text)]">
                        <CheckCircle2 className="size-3" aria-hidden="true" />
                        On-time
                      </span>
                    )}
                    <span className="inline-flex items-center gap-0.5 text-xs font-bold text-paper">
                      <Star className="size-3.5 fill-[var(--gold)] text-[var(--gold)]" aria-hidden="true" />
                      {r.stars}.0
                    </span>
                  </div>
                </div>
                {r.comment && <p className="mt-2 text-sm text-muted">{r.comment}</p>}
                {r.photoUrl && isSafeReviewPhotoUrl(r.photoUrl) && (
                  <a
                    href={r.photoUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-3 block w-fit overflow-hidden rounded-xl border border-line bg-[var(--surface)]"
                    aria-label={`Open photo from ${r.reviewerName || "this reviewer"}'s review`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={r.photoUrl}
                      alt={`Photo from ${r.reviewerName || "a reviewer"}'s review of ${shop.name}`}
                      loading="lazy"
                      className="max-h-72 w-auto max-w-full object-cover"
                    />
                  </a>
                )}
              </div>
            ))
          )}
        </div>
      )}
      <RepostModal
        open={repostTarget !== null}
        onClose={() => setRepostTarget(null)}
        target={repostTarget}
        roles={{ canPostPersonal: true, canPostAsShop: myShops.length > 0, canPostAsOrganizer: false }}
        myShops={myShops}
        isPreview={isPreview}
      />

      <ShareItemModal
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        title={shop.name}
        text={`Check out ${shop.name} (${shopTypeLabel(shop.shopType)}) on Azantix`}
        url={`/shops/${encodeURIComponent(shop.slug)}`}
        isPreview={isPreview}
      />

      <BookingRequestModal
        open={quoteOpen}
        shop={shop}
        items={items}
        initialItem={quoteItem}
        previewOnly={isPreview}
        onClose={() => setQuoteOpen(false)}
      />

      {reservations?.enabled && (
        <RestaurantReservationModal
          open={reserveOpen}
          onClose={() => setReserveOpen(false)}
          shopName={shop.name}
          shopSlug={shop.slug}
          reservations={reservations}
          onBooked={() => {
            fetchShopReservations(shop.id).then(setReservations).catch(() => {});
          }}
        />
      )}
    </div>
  );
}
