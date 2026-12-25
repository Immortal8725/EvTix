"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import {
  BarChart3,
  Check,
  Clock,
  Flame,
  Lock,
  MapPin,
  ShieldCheck,
  Sparkles,
  Store,
  TrendingUp,
  Users,
} from "lucide-react";
import { getToken } from "@/lib/api";
import { OrganiserTierBadge } from "@/components/organiser-tier-badge";
import {
  buildPreviewInsights,
  fetchMyTier,
  fetchOrganizerInsights,
  fetchTierPlans,
  formatPeakSlot,
  partnerShopLimitLabel,
  POPIA_GUARANTEE,
  PREVIEW_SAMPLE_PLANS,
  startTierCheckout,
  tierRank,
  type MyTierStatus,
  type OrganizerInsightsResponse,
  type OrganizerTier,
  type TierPlan,
} from "@/lib/organizer-tiers";

const TIER_ORDER: OrganizerTier[] = ["FREE", "TIER_1", "TIER_2", "TIER_3"];

export function OrganizerTiersHub() {
  const searchParams = useSearchParams();
  const isPreview = searchParams.get("preview") === "sample";
  const initialPreviewTier = (searchParams.get("tier")?.toUpperCase() as OrganizerTier) || "TIER_1";
  const validPreviewTier: OrganizerTier = TIER_ORDER.includes(initialPreviewTier) ? initialPreviewTier : "TIER_1";

  const [plans, setPlans] = useState<TierPlan[]>(isPreview ? PREVIEW_SAMPLE_PLANS : []);
  const [myTier, setMyTier] = useState<MyTierStatus | null>(null);
  const [previewTier, setPreviewTier] = useState<OrganizerTier>(validPreviewTier);
  const [city, setCity] = useState("");
  const [insights, setInsights] = useState<OrganizerInsightsResponse | null>(
    isPreview ? buildPreviewInsights(validPreviewTier) : null,
  );
  const [loading, setLoading] = useState(!isPreview);
  const [signedIn, setSignedIn] = useState(false);
  const [checkoutBusy, setCheckoutBusy] = useState<OrganizerTier | null>(null);
  const [checkoutMsg, setCheckoutMsg] = useState<{ tone: "gold" | "muted"; text: string } | null>(null);

  const activeTier: OrganizerTier = isPreview ? previewTier : myTier?.tier || "FREE";

  const loadLive = useCallback(async (cityQuery: string) => {
    setLoading(true);
    try {
      const planRes = await fetchTierPlans();
      setPlans(planRes.plans?.length ? planRes.plans : PREVIEW_SAMPLE_PLANS);
    } catch {
      setPlans(PREVIEW_SAMPLE_PLANS);
    }

    const token = getToken();
    setSignedIn(Boolean(token));
    if (token) {
      try {
        const [meRes, insRes] = await Promise.all([
          fetchMyTier(),
          fetchOrganizerInsights(cityQuery),
        ]);
        setMyTier(meRes);
        setInsights(insRes);
      } catch {
        setInsights(null);
      }
    } else {
      setMyTier(null);
      setInsights(null);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    if (isPreview) {
      setPlans(PREVIEW_SAMPLE_PLANS);
      setInsights(buildPreviewInsights(previewTier, city));
      setLoading(false);
      return;
    }
    void loadLive(city);
  }, [isPreview, previewTier, city, loadLive]);

  async function handleUpgrade(tier: Exclude<OrganizerTier, "FREE">) {
    setCheckoutMsg(null);
    if (isPreview) {
      setPreviewTier(tier);
      setCheckoutMsg({
        tone: "gold",
        text: `Preview switched to ${tier.replace("_", " ")} so you can inspect the unlocked emblem & insights.`,
      });
      return;
    }
    if (!signedIn) {
      window.location.href = `/login?next=/organizer/tiers`;
      return;
    }
    setCheckoutBusy(tier);
    try {
      const res = await startTierCheckout(tier);
      if (res.status === "CHECKOUT_READY" && res.authorizationUrl) {
        window.location.href = res.authorizationUrl;
        return;
      }
      setCheckoutMsg({
        tone: "muted",
        text:
          res.message ||
          "Paystack subscription billing is not yet configured in this environment. No charge was made.",
      });
    } catch (err) {
      setCheckoutMsg({
        tone: "muted",
        text: err instanceof Error ? err.message : "Could not start upgrade right now.",
      });
    } finally {
      setCheckoutBusy(null);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-8">
      {/* Header */}
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-gold/40 bg-gold/10 px-3 py-1 text-xs font-semibold text-[var(--gold-text)]">
              <Sparkles className="size-3.5" aria-hidden="true" />
              Azantix Organiser Tiers &amp; Intelligence
            </span>
            {isPreview && (
              <span className="rounded-full border border-line bg-[var(--surface)] px-2.5 py-1 text-[11px] font-semibold text-muted">
                Preview sample data
              </span>
            )}
          </div>
          <h1 className="font-display text-3xl tracking-tight text-paper sm:text-4xl">
            Organiser Tiers, Emblems &amp; Audience Insights
          </h1>
          <p className="max-w-2xl text-sm text-muted">
            Earn a verified emblem across Explore and posts, attach partner food, catering or merch Shops to your
            events, and unlock POPIA-safe demand intelligence before you book a venue.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/organizer"
            className="inline-flex min-h-9 items-center rounded-xl border border-line bg-card px-3.5 text-xs font-semibold text-paper hover:border-gold"
          >
            Organiser Hub
          </Link>
          <Link
            href="/shops"
            className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-line bg-card px-3.5 text-xs font-semibold text-paper hover:border-gold"
          >
            <Store className="size-3.5 text-[var(--gold-text)]" aria-hidden="true" />
            Browse Partner Shops
          </Link>
        </div>
      </header>

      {/* Active tier status + Preview switcher */}
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-line bg-card p-4">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs font-semibold uppercase tracking-wider text-muted">Active tier</span>
          <span className="text-sm font-bold text-paper">
            {plans.find((p) => p.tier === activeTier)?.name || "Free Organiser"}
          </span>
          <OrganiserTierBadge tier={activeTier} size="md" />
        </div>
        {isPreview ? (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-xs text-muted">Simulate tier:</span>
            {TIER_ORDER.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setPreviewTier(t)}
                className={
                  previewTier === t
                    ? "min-h-8 rounded-full bg-gold px-3 text-xs font-semibold text-ink"
                    : "min-h-8 rounded-full border border-line bg-[var(--surface)] px-3 text-xs font-semibold text-muted hover:border-gold hover:text-paper"
                }
              >
                {t === "FREE" ? "Free" : t.replace("_", " ")}
              </button>
            ))}
          </div>
        ) : !signedIn ? (
          <Link
            href="/login?next=/organizer/tiers"
            className="inline-flex min-h-9 items-center rounded-xl bg-action px-4 text-xs font-semibold text-action-fg hover:bg-action-hover"
          >
            Sign in to view your tier &amp; live insights
          </Link>
        ) : null}
      </section>

      {checkoutMsg && (
        <div
          role="status"
          className={
            checkoutMsg.tone === "gold"
              ? "rounded-2xl border border-gold/50 bg-gold/10 px-4 py-3 text-sm font-medium text-[var(--gold-text)]"
              : "rounded-2xl border border-line bg-[var(--surface)] px-4 py-3 text-sm text-paper"
          }
        >
          {checkoutMsg.text}
        </div>
      )}

      {/* Plans & Emblems Comparison */}
      <section aria-labelledby="plans-heading" className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 id="plans-heading" className="font-display text-2xl text-paper">
              Monthly Plans &amp; Verified Emblems
            </h2>
            <p className="text-xs text-muted">
              Billed in South African Rand (ZAR) via Paystack subscriptions. Server-enforced entitlements.
            </p>
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {plans.map((plan) => {
            const isCurrent = plan.tier === activeTier;
            const isGoldHighlight = plan.tier === "TIER_2";
            const isCrown = plan.tier === "TIER_3";
            const canUpgrade = plan.tier !== "FREE" && tierRank(plan.tier) > tierRank(activeTier);

            return (
              <article
                key={plan.tier}
                className={
                  isCrown
                    ? "relative flex flex-col justify-between rounded-2xl border-2 border-gold bg-card p-5 shadow-md"
                    : isGoldHighlight
                      ? "relative flex flex-col justify-between rounded-2xl border border-gold/60 bg-card p-5"
                      : "relative flex flex-col justify-between rounded-2xl border border-line bg-card p-5"
                }
              >
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                        {plan.tier === "FREE" ? "Starter" : plan.tier.replace("_", " ")}
                      </p>
                      <h3 className="mt-0.5 font-display text-xl text-paper">{plan.name}</h3>
                    </div>
                    {isCurrent && (
                      <span className="rounded-full border border-gold/50 bg-gold/15 px-2.5 py-0.5 text-[11px] font-semibold text-[var(--gold-text)]">
                        Current
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="font-display text-3xl font-bold text-paper">{plan.priceDisplay}</span>
                    {plan.tier !== "FREE" ? (
                      <OrganiserTierBadge tier={plan.tier} size="sm" compact />
                    ) : (
                      <span className="rounded-full border border-line bg-[var(--surface)] px-2 py-0.5 text-[11px] text-muted">
                        No emblem
                      </span>
                    )}
                  </div>

                  <p className="text-xs leading-relaxed text-muted">{plan.tagline}</p>

                  <div className="rounded-xl border border-line bg-[var(--surface)] px-3 py-2 text-xs font-semibold text-paper">
                    <span className="inline-flex items-center gap-1.5">
                      <Store className="size-3.5 text-[var(--gold-text)]" aria-hidden="true" />
                      {partnerShopLimitLabel(plan.maxPartnerShopsPerEvent)}
                    </span>
                  </div>

                  <ul className="space-y-2 text-xs text-paper">
                    {plan.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2">
                        <Check className="mt-0.5 size-3.5 shrink-0 text-[var(--gold-text)]" aria-hidden="true" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-6 pt-3">
                  {plan.tier === "FREE" ? (
                    <div className="flex min-h-10 items-center justify-center rounded-xl border border-line bg-[var(--surface)] text-xs font-semibold text-muted">
                      Included with every account
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={checkoutBusy === plan.tier || (isCurrent && !isPreview)}
                      onClick={() => handleUpgrade(plan.tier as Exclude<OrganizerTier, "FREE">)}
                      className={
                        isCrown || isGoldHighlight
                          ? "inline-flex min-h-10 w-full items-center justify-center rounded-xl bg-action px-4 text-xs font-bold text-action-fg hover:bg-action-hover disabled:opacity-60"
                          : "inline-flex min-h-10 w-full items-center justify-center rounded-xl border border-gold/60 bg-gold/10 px-4 text-xs font-bold text-[var(--gold-text)] hover:bg-gold/20 disabled:opacity-60"
                      }
                    >
                      {checkoutBusy === plan.tier
                        ? "Starting Paystack…"
                        : isCurrent
                          ? "Active plan"
                          : canUpgrade
                            ? `Upgrade to ${plan.name}`
                            : `Select ${plan.name}`}
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* POPIA Privacy Guarantee */}
      <section className="flex items-start gap-3 rounded-2xl border border-gold/40 bg-gold/5 p-4">
        <ShieldCheck className="mt-0.5 size-5 shrink-0 text-[var(--gold-text)]" aria-hidden="true" />
        <div className="space-y-1">
          <h2 className="text-sm font-bold text-paper">POPIA Privacy Guarantee</h2>
          <p className="text-xs leading-relaxed text-muted">{insights?.popiaNotice || POPIA_GUARANTEE}</p>
        </div>
      </section>

      {/* Audience Insights Dashboard */}
      <section id="insights" aria-labelledby="insights-heading" className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="insights-heading" className="font-display text-2xl text-paper">
              POPIA-Safe Audience Insights
            </h2>
            <p className="text-xs text-muted">
              Aggregated city demand, buying peaks, spend bands, squad sizes, and Tier 3 City Trend Radar.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <MapPin className="size-4 text-[var(--gold-text)]" aria-hidden="true" />
            <input
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="Filter city (e.g. Pretoria)"
              aria-label="Filter insights by city"
              className="min-h-9 w-48 rounded-xl border border-line bg-input px-3 text-xs text-paper placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-gold"
            />
          </div>
        </div>

        {loading ? (
          <div className="grid gap-4 md:grid-cols-2">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-44 animate-pulse rounded-2xl border border-line bg-card" />
            ))}
          </div>
        ) : !insights ? (
          <div className="rounded-2xl border border-line bg-card p-6 text-center">
            <BarChart3 className="mx-auto size-7 text-[var(--gold-text)]" aria-hidden="true" />
            <h3 className="mt-2 font-display text-xl text-paper">Sign in to load your live insights</h3>
            <p className="mt-1 text-xs text-muted">
              Your tier entitlements are verified on the server and unlock city demand, buying peaks, and Trend Radar.
            </p>
            <Link
              href="/login?next=/organizer/tiers"
              className="mt-4 inline-flex min-h-9 items-center rounded-xl bg-action px-4 text-xs font-semibold text-action-fg hover:bg-action-hover"
            >
              Sign in
            </Link>
          </div>
        ) : (
          <div className="space-y-5">
            {/* Basic metrics (Free+) */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <MetricTile label="Total events" value={String(insights.basic.totalEvents)} />
              <MetricTile label="Published events" value={String(insights.basic.publishedEvents)} />
              <MetricTile label="Tickets sold" value={insights.basic.ticketsSold.toLocaleString("en-ZA")} />
              <MetricTile label="Opt-in followers" value={insights.basic.optInFollowers.toLocaleString("en-ZA")} />
            </div>

            {/* Tier 1 Section */}
            <div className="rounded-2xl border border-line bg-card p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <MapPin className="size-4 text-[var(--gold-text)]" aria-hidden="true" />
                  <h3 className="font-display text-lg text-paper">City Demand &amp; Attendee Retention</h3>
                </div>
                <OrganiserTierBadge tier="TIER_1" size="sm" compact />
              </div>

              {insights.tier1.locked || !insights.tier1.data ? (
                <LockedCallout
                  tierName="Tier 1 · Verified Organiser (R149/mo)"
                  summary="Unlock city/area interest signals, active local shops per city, new vs repeat attendee breakdown, and up to 2 partner Shops per event."
                  onUpgrade={() => handleUpgrade("TIER_1")}
                />
              ) : (
                <div className="mt-4 grid gap-4 md:grid-cols-3">
                  <div className="space-y-2.5 md:col-span-2">
                    <p className="text-xs font-semibold uppercase tracking-wider text-muted">
                      City interest overview
                    </p>
                    {insights.tier1.data.cityInterestOverview.length === 0 ? (
                      <p className="text-xs text-muted">No city interest signals recorded yet.</p>
                    ) : (
                      <div className="space-y-2">
                        {insights.tier1.data.cityInterestOverview.map((c) => {
                          const maxSig = Math.max(
                            1,
                            ...insights.tier1.data!.cityInterestOverview.map((x) => x.interestSignals),
                          );
                          const widthPct = Math.max(8, Math.round((c.interestSignals / maxSig) * 100));
                          return (
                            <div key={c.city} className="space-y-1">
                              <div className="flex items-center justify-between text-xs">
                                <span className="font-semibold text-paper">{c.city}</span>
                                <span className="text-muted">
                                  {c.interestSignals} signals · {c.eventsCount} events · {c.activeShops} shops
                                </span>
                              </div>
                              <div className="h-2 overflow-hidden rounded-full bg-[var(--surface)]">
                                <div className="h-full rounded-full bg-gold" style={{ width: `${widthPct}%` }} />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-col justify-between rounded-xl border border-line bg-[var(--surface)] p-4">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-muted">
                        New vs repeat attendees
                      </p>
                      <p className="mt-2 font-display text-3xl font-bold text-[var(--gold-text)]">
                        {insights.tier1.data.repeatAttendeePct}%
                      </p>
                      <p className="text-xs text-muted">repeat attendees across your events</p>
                    </div>
                    <div className="mt-4 flex items-center justify-between border-t border-line pt-3 text-xs">
                      <span className="text-muted">
                        New: <strong className="text-paper">{insights.tier1.data.newAttendees}</strong>
                      </span>
                      <span className="text-muted">
                        Repeat: <strong className="text-paper">{insights.tier1.data.repeatAttendees}</strong>
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Tier 2 Section */}
            <div className="rounded-2xl border border-line bg-card p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <BarChart3 className="size-4 text-[var(--gold-text)]" aria-hidden="true" />
                  <h3 className="font-display text-lg text-paper">Deep Aggregated Audience Insights</h3>
                </div>
                <OrganiserTierBadge tier="TIER_2" size="sm" compact />
              </div>

              {insights.tier2.locked || !insights.tier2.data ? (
                <LockedCallout
                  tierName="Tier 2 · Pro Organiser (R399/mo)"
                  summary="Unlock top genres & vibes, peak ticket-buying days/hours (SAST), ZAR spend bands, typical squad sizes, opt-in broadcast reach, and unlimited partner Shops."
                  onUpgrade={() => handleUpgrade("TIER_2")}
                />
              ) : (
                <div className="mt-4 grid gap-4 lg:grid-cols-3">
                  {/* Top categories */}
                  <div className="space-y-2 rounded-xl border border-line bg-[var(--surface)] p-4">
                    <p className="text-xs font-semibold uppercase tracking-wider text-muted">Top vibes &amp; categories</p>
                    <ul className="space-y-2 text-xs">
                      {insights.tier2.data.topCategories.map((cat) => (
                        <li key={cat.category} className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-paper">{cat.category}</span>
                          <span className="text-muted">
                            {cat.interestCount} likes · {cat.ticketOrders} orders
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* Peak buying times */}
                  <div className="space-y-2 rounded-xl border border-line bg-[var(--surface)] p-4">
                    <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted">
                      <Clock className="size-3.5 text-[var(--gold-text)]" aria-hidden="true" />
                      Peak buying windows
                    </p>
                    <ul className="space-y-2 text-xs">
                      {insights.tier2.data.peakBuyingTimes.map((slot) => (
                        <li
                          key={`${slot.dayOfWeek}-${slot.hourOfDay}`}
                          className="flex items-center justify-between gap-2"
                        >
                          <span className="font-semibold text-paper">
                            {formatPeakSlot(slot.dayOfWeek, slot.hourOfDay)}
                          </span>
                          <span className="text-[var(--gold-text)] font-semibold">{slot.orderCount} orders</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* Spend bands & Squad size */}
                  <div className="space-y-3 rounded-xl border border-line bg-[var(--surface)] p-4">
                    <p className="text-xs font-semibold uppercase tracking-wider text-muted">ZAR spend bands</p>
                    <div className="space-y-1.5">
                      {insights.tier2.data.spendBands.map((b) => (
                        <div key={b.bandLabel} className="flex items-center justify-between text-xs">
                          <span className="text-paper">{b.bandLabel}</span>
                          <span className="font-semibold text-[var(--gold-text)]">{b.sharePct}%</span>
                        </div>
                      ))}
                    </div>
                    <div className="flex items-center justify-between border-t border-line pt-3 text-xs">
                      <span className="inline-flex items-center gap-1 text-muted">
                        <Users className="size-3.5 text-[var(--gold-text)]" aria-hidden="true" />
                        Avg squad size
                      </span>
                      <strong className="text-sm text-paper">{insights.tier2.data.averageSquadSize} people</strong>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Tier 3 Section: Trend Radar */}
            <div className="rounded-2xl border-2 border-gold/60 bg-card p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Flame className="size-4 text-[var(--gold-text)]" aria-hidden="true" />
                  <h3 className="font-display text-lg text-paper">City-Wide Trend Radar</h3>
                </div>
                <OrganiserTierBadge tier="TIER_3" size="sm" />
              </div>

              {insights.tier3.locked || !insights.tier3.data ? (
                <LockedCallout
                  tierName="Tier 3 · Premier Promoter (R899/mo)"
                  summary="Spot which areas and genres are heating up across Azantix before you book a venue, unlock featured Explore slots, VIP opt-in reach, and reduced platform fees."
                  onUpgrade={() => handleUpgrade("TIER_3")}
                />
              ) : (
                <div className="mt-4 space-y-4">
                  <div className="grid gap-3 md:grid-cols-2">
                    {insights.tier3.data.heatingUpAreas.map((area) => (
                      <div
                        key={area.city}
                        className="rounded-xl border border-gold/30 bg-[var(--surface)] p-4"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-sm font-bold text-paper">{area.city}</p>
                            <p className="text-xs text-muted">Hottest vibe: {area.topCategory}</p>
                          </div>
                          <span className="inline-flex items-center gap-1 rounded-full bg-gold/15 px-2.5 py-0.5 text-xs font-bold text-[var(--gold-text)]">
                            <TrendingUp className="size-3" aria-hidden="true" />
                            {area.momentumScore}
                          </span>
                        </div>
                        <div className="mt-3 flex items-center justify-between text-xs text-muted">
                          <span>{area.recentSignals} signals (last 30d)</span>
                          <span>{area.nearbyShopsCount} partner-ready shops</span>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-[var(--surface)] px-4 py-3 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-paper">Rising categories:</span>
                      {insights.tier3.data.risingCategories.map((rc) => (
                        <span
                          key={rc.category}
                          className="rounded-full border border-gold/40 bg-gold/10 px-2.5 py-0.5 font-semibold text-[var(--gold-text)]"
                        >
                          {rc.category}
                        </span>
                      ))}
                    </div>
                    <div className="flex flex-wrap items-center gap-3 font-semibold text-paper">
                      <span>VIP opt-in reach: {insights.tier3.data.vipOptInCount.toLocaleString("en-ZA")}</span>
                      {insights.tier3.data.featuredExploreEligible && (
                        <span className="text-[var(--gold-text)]">★ Featured Explore active</span>
                      )}
                      {insights.tier3.data.reducedPlatformFeeActive && (
                        <span className="text-[var(--gold-text)]">✓ Reduced fee tier</span>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

function MetricTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-line bg-card p-4">
      <p className="text-xs text-muted">{label}</p>
      <p className="mt-1 font-display text-2xl font-bold text-paper">{value}</p>
    </div>
  );
}

function LockedCallout({
  tierName,
  summary,
  onUpgrade,
}: {
  tierName: string;
  summary: string;
  onUpgrade: () => void;
}) {
  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-dashed border-gold/40 bg-[var(--surface)] p-4">
      <div className="flex items-start gap-3">
        <Lock className="mt-0.5 size-4 shrink-0 text-[var(--gold-text)]" aria-hidden="true" />
        <div className="space-y-1">
          <p className="text-xs font-bold text-paper">Locked — requires {tierName}</p>
          <p className="max-w-xl text-xs text-muted">{summary}</p>
        </div>
      </div>
      <button
        type="button"
        onClick={onUpgrade}
        className="inline-flex min-h-9 shrink-0 items-center rounded-xl bg-action px-4 text-xs font-bold text-action-fg hover:bg-action-hover"
      >
        Unlock {tierName.split("·")[0].trim()}
      </button>
    </div>
  );
}
