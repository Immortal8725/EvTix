import { api } from "./api";

export type OrganizerTier = "FREE" | "TIER_1" | "TIER_2" | "TIER_3";
export type OrganizerEmblem = "NONE" | "SILVER_TICK" | "GOLD_TICK" | "CROWN_GOLD";

export type TierPlan = {
  tier: OrganizerTier;
  name: string;
  tagline: string;
  monthlyPriceCents: number;
  currency: string;
  priceDisplay: string;
  emblem: OrganizerEmblem;
  emblemLabel: string;
  maxPartnerShopsPerEvent: number;
  priorityExplore: boolean;
  featuredExplore: boolean;
  reducedPlatformFee: boolean;
  features: string[];
  insightsUnlocked: string[];
};

export type MyTierStatus = {
  tier: OrganizerTier;
  tierName: string;
  emblem: OrganizerEmblem;
  emblemLabel: string;
  status: string;
  monthlyPriceCents: number;
  priceDisplay: string;
  startedAt?: string | null;
  expiresAt?: string | null;
  entitlements: {
    maxPartnerShopsPerEvent: number;
    unlimitedPartnerShops: boolean;
    priorityExplore: boolean;
    featuredExplore: boolean;
    reducedPlatformFee: boolean;
    tier1Insights: boolean;
    tier2Insights: boolean;
    tier3TrendRadar: boolean;
    recurringStories?: boolean;
  };
};

export type CheckoutResponse = {
  status: "CHECKOUT_READY" | "PENDING_BILLING_CONFIG";
  tier: OrganizerTier;
  tierName: string;
  monthlyPriceCents: number;
  currency: string;
  reference?: string;
  authorizationUrl?: string;
  message?: string;
};

export type BasicMetrics = {
  totalEvents: number;
  publishedEvents: number;
  ticketsSold: number;
  optInFollowers: number;
};

export type CityDemand = {
  city: string;
  interestSignals: number;
  eventsCount: number;
  activeShops: number;
};

export type Tier1Insights = {
  cityInterestOverview: CityDemand[];
  newAttendees: number;
  repeatAttendees: number;
  repeatAttendeePct: number;
  maxPartnerShopsPerEvent: number;
};

export type CategoryDemand = {
  category: string;
  interestCount: number;
  ticketOrders: number;
};

export type PeakTimeSlot = {
  dayOfWeek: string;
  hourOfDay: number;
  orderCount: number;
};

export type SpendBand = {
  bandLabel: string;
  orderCount: number;
  sharePct: number;
};

export type Tier2Insights = {
  topCategories: CategoryDemand[];
  peakBuyingTimes: PeakTimeSlot[];
  spendBands: SpendBand[];
  averageSquadSize: number;
  optInFollowerReach: number;
};

export type TrendingArea = {
  city: string;
  topCategory: string;
  recentSignals: number;
  momentumScore: number;
  nearbyShopsCount: number;
};

export type Tier3TrendRadar = {
  heatingUpAreas: TrendingArea[];
  risingCategories: CategoryDemand[];
  vipOptInCount: number;
  featuredExploreEligible: boolean;
  reducedPlatformFeeActive: boolean;
};

export type GatedSection<T> = {
  locked: boolean;
  requiredTier: OrganizerTier;
  requiredTierName: string;
  data: T | null;
};

export type OrganizerInsightsResponse = {
  activeTier: OrganizerTier;
  emblem: OrganizerEmblem;
  cityFilter: string;
  popiaNotice: string;
  basic: BasicMetrics;
  tier1: GatedSection<Tier1Insights>;
  tier2: GatedSection<Tier2Insights>;
  tier3: GatedSection<Tier3TrendRadar>;
};

export type PartnerShopSummary = {
  id: string;
  slug: string;
  name: string;
  shopType: string;
  city: string;
  logoUrl?: string | null;
  ratingAvg: number;
  ratingCount: number;
  urgentAvailable: boolean;
  urgentMaxGuests?: number | null;
  urgentLeadTimeHours?: number | null;
};

const TIER_RANK: Record<OrganizerTier, number> = {
  FREE: 0,
  TIER_1: 1,
  TIER_2: 2,
  TIER_3: 3,
};

export function tierRank(tier?: OrganizerTier | string | null): number {
  if (!tier) return 0;
  const key = tier.toUpperCase() as OrganizerTier;
  return TIER_RANK[key] ?? 0;
}

export function canUnlockSection(
  activeTier: OrganizerTier | string | null | undefined,
  requiredTier: OrganizerTier,
): boolean {
  return tierRank(activeTier) >= tierRank(requiredTier);
}

export function partnerShopLimitLabel(maxShops: number): string {
  if (maxShops < 0) return "Unlimited partner Shops";
  if (maxShops === 0) return "No partner Shops";
  return `Up to ${maxShops} partner Shops / event`;
}

export function formatPeakSlot(dayOfWeek: string, hourOfDay: number): string {
  const hr = Math.max(0, Math.min(23, Math.floor(hourOfDay)));
  const hh = String(hr).padStart(2, "0");
  return `${dayOfWeek} · ${hh}:00 SAST`;
}

export function tierBadgeMeta(tier?: OrganizerTier | string | null): {
  show: boolean;
  label: string;
  shortLabel: string;
  emblem: OrganizerEmblem;
} {
  switch ((tier || "").toUpperCase()) {
    case "TIER_1":
      return { show: true, label: "Tier 1 · Silver Verified", shortLabel: "Verified", emblem: "SILVER_TICK" };
    case "TIER_2":
      return { show: true, label: "Tier 2 · Gold Verified", shortLabel: "Pro Gold", emblem: "GOLD_TICK" };
    case "TIER_3":
      return { show: true, label: "Tier 3 · Premier Crown", shortLabel: "Premier", emblem: "CROWN_GOLD" };
    default:
      return { show: false, label: "Free Organiser", shortLabel: "Free", emblem: "NONE" };
  }
}

export const POPIA_GUARANTEE =
  "POPIA-safe guarantee: All audience insights are strictly aggregated demand trends and opt-in follower counts. Personal emails, phone numbers, and individual identities are never exposed.";

export const PREVIEW_SAMPLE_PLANS: TierPlan[] = [
  {
    tier: "FREE",
    name: "Free Organiser",
    tagline: "Launch events and track core ticket counts.",
    monthlyPriceCents: 0,
    currency: "ZAR",
    priceDisplay: "R0/mo",
    emblem: "NONE",
    emblemLabel: "No emblem",
    maxPartnerShopsPerEvent: 0,
    priorityExplore: false,
    featuredExplore: false,
    reducedPlatformFee: false,
    features: [
      "Standard event publishing & QR check-in",
      "Basic ticket counts and opt-in follower counter",
      "Post updates with Organiser role badge",
    ],
    insightsUnlocked: ["Core event & ticket totals"],
  },
  {
    tier: "TIER_1",
    name: "Verified Organiser",
    tagline: "Build trust with a Silver emblem, area demand overview, and partner shops.",
    monthlyPriceCents: 14900,
    currency: "ZAR",
    priceDisplay: "R149/mo",
    emblem: "SILVER_TICK",
    emblemLabel: "Silver Verified",
    maxPartnerShopsPerEvent: 2,
    priorityExplore: false,
    featuredExplore: false,
    reducedPlatformFee: false,
    features: [
      "Silver Verified Organiser emblem on posts & profiles",
      "Attach up to 2 partner food, catering or merch Shops per event",
      "City & area interest overview",
      "New vs repeat attendee breakdown",
    ],
    insightsUnlocked: ["City/area demand overview", "New vs repeat attendee ratio"],
  },
  {
    tier: "TIER_2",
    name: "Pro Organiser",
    tagline: "Gold verified emblem, priority Explore reach, and deep POPIA-safe audience insights.",
    monthlyPriceCents: 39900,
    currency: "ZAR",
    priceDisplay: "R399/mo",
    emblem: "GOLD_TICK",
    emblemLabel: "Gold Verified",
    maxPartnerShopsPerEvent: -1,
    priorityExplore: true,
    featuredExplore: false,
    reducedPlatformFee: false,
    features: [
      "Azantix Gold Verified emblem across Explore & posts",
      "Priority Explore ranking boost",
      "Unlimited partner Shops attached to any event",
      "Deep aggregated audience insights & opt-in reach stats",
    ],
    insightsUnlocked: [
      "Everything in Tier 1",
      "Top categories & vibes by city",
      "Peak ticket-buying days & hours",
      "Average spend bands & typical squad sizes",
      "Opt-in follower broadcast reach",
    ],
  },
  {
    tier: "TIER_3",
    name: "Premier Promoter",
    tagline: "Black & Gold Crown emblem, city-wide Trend Radar, featured Explore slots, and reduced platform fees.",
    monthlyPriceCents: 89900,
    currency: "ZAR",
    priceDisplay: "R899/mo",
    emblem: "CROWN_GOLD",
    emblemLabel: "Premier Crown",
    maxPartnerShopsPerEvent: -1,
    priorityExplore: true,
    featuredExplore: true,
    reducedPlatformFee: true,
    features: [
      "Black & Gold Premier Crown emblem",
      "Featured Explore slots eligibility",
      "City-wide Trend Radar before you book a venue",
      "VIP opt-in early-access list count & reduced platform fee badge",
      "Recurring Stories — auto-republish daily or weekly on the Home strip",
    ],
    insightsUnlocked: [
      "Everything in Tier 2",
      "City-wide Trend Radar (heating-up areas & rising genres)",
      "VIP opt-in list metrics",
    ],
  },
];

export function buildPreviewInsights(activeTier: OrganizerTier, cityFilter = ""): OrganizerInsightsResponse {
  const allowT1 = canUnlockSection(activeTier, "TIER_1");
  const allowT2 = canUnlockSection(activeTier, "TIER_2");
  const allowT3 = canUnlockSection(activeTier, "TIER_3");
  const meta = tierBadgeMeta(activeTier);

  const sampleT1: Tier1Insights = {
    cityInterestOverview: [
      { city: "Pretoria", interestSignals: 642, eventsCount: 28, activeShops: 14 },
      { city: "Johannesburg", interestSignals: 518, eventsCount: 21, activeShops: 19 },
      { city: "Centurion", interestSignals: 294, eventsCount: 11, activeShops: 7 },
      { city: "Sandton", interestSignals: 241, eventsCount: 9, activeShops: 11 },
    ],
    newAttendees: 486,
    repeatAttendees: 264,
    repeatAttendeePct: 35.2,
    maxPartnerShopsPerEvent: activeTier === "TIER_1" ? 2 : -1,
  };

  const sampleT2: Tier2Insights = {
    topCategories: [
      { category: "Amapiano", interestCount: 412, ticketOrders: 285 },
      { category: "Sunday Soul & Jazz", interestCount: 268, ticketOrders: 174 },
      { category: "Lifestyle & Food", interestCount: 215, ticketOrders: 142 },
      { category: "Afro-Tech", interestCount: 164, ticketOrders: 98 },
    ],
    peakBuyingTimes: [
      { dayOfWeek: "Friday", hourOfDay: 17, orderCount: 118 },
      { dayOfWeek: "Thursday", hourOfDay: 19, orderCount: 94 },
      { dayOfWeek: "Saturday", hourOfDay: 12, orderCount: 81 },
      { dayOfWeek: "Wednesday", hourOfDay: 20, orderCount: 56 },
    ],
    spendBands: [
      { bandLabel: "R150 – R349", orderCount: 312, sharePct: 47.6 },
      { bandLabel: "R350 – R699", orderCount: 184, sharePct: 28.1 },
      { bandLabel: "Under R150", orderCount: 98, sharePct: 15.0 },
      { bandLabel: "R700+", orderCount: 61, sharePct: 9.3 },
    ],
    averageSquadSize: 4.2,
    optInFollowerReach: 1280,
  };

  const sampleT3: Tier3TrendRadar = {
    heatingUpAreas: [
      { city: "Pretoria East", topCategory: "Amapiano Rooftops", recentSignals: 438, momentumScore: 92.4, nearbyShopsCount: 12 },
      { city: "Braamfontein", topCategory: "Afro-Tech & Art", recentSignals: 365, momentumScore: 86.1, nearbyShopsCount: 16 },
      { city: "Midrand", topCategory: "Daytime Food & Music", recentSignals: 249, momentumScore: 78.5, nearbyShopsCount: 9 },
      { city: "Hatfield", topCategory: "Campus & Hip-Hop", recentSignals: 214, momentumScore: 74.0, nearbyShopsCount: 8 },
    ],
    risingCategories: [
      { category: "Daytime Rooftop Sessions", interestCount: 312, ticketOrders: 168 },
      { category: "Food + Live Vinyl", interestCount: 224, ticketOrders: 119 },
      { category: "Private Squad Tables", interestCount: 188, ticketOrders: 104 },
    ],
    vipOptInCount: 1280,
    featuredExploreEligible: true,
    reducedPlatformFeeActive: true,
  };

  return {
    activeTier,
    emblem: meta.emblem,
    cityFilter,
    popiaNotice: POPIA_GUARANTEE,
    basic: {
      totalEvents: 14,
      publishedEvents: 11,
      ticketsSold: 2460,
      optInFollowers: 1280,
    },
    tier1: {
      locked: !allowT1,
      requiredTier: "TIER_1",
      requiredTierName: "Verified Organiser",
      data: allowT1 ? sampleT1 : null,
    },
    tier2: {
      locked: !allowT2,
      requiredTier: "TIER_2",
      requiredTierName: "Pro Organiser",
      data: allowT2 ? sampleT2 : null,
    },
    tier3: {
      locked: !allowT3,
      requiredTier: "TIER_3",
      requiredTierName: "Premier Promoter",
      data: allowT3 ? sampleT3 : null,
    },
  };
}

export async function fetchTierPlans(): Promise<{ plans: TierPlan[]; currency: string; popiaNotice: string }> {
  return api("/api/v1/organizer/tiers/plans");
}

export async function fetchMyTier(): Promise<MyTierStatus> {
  return api("/api/v1/organizer/tiers/me");
}

export async function startTierCheckout(tier: Exclude<OrganizerTier, "FREE">): Promise<CheckoutResponse> {
  return api("/api/v1/organizer/tiers/checkout", {
    method: "POST",
    body: JSON.stringify({ tier }),
  });
}

export async function fetchOrganizerInsights(city?: string): Promise<OrganizerInsightsResponse> {
  const qs = city && city.trim() ? `?city=${encodeURIComponent(city.trim())}` : "";
  return api(`/api/v1/organizer/insights${qs}`);
}

export async function listEventPartnerShops(eventId: string): Promise<{ eventId: string; shops: PartnerShopSummary[]; total: number }> {
  return api(`/api/v1/events/${encodeURIComponent(eventId)}/partner-shops`);
}

export async function attachEventPartnerShop(eventId: string, shopId: string) {
  return api(`/api/v1/events/${encodeURIComponent(eventId)}/partner-shops`, {
    method: "POST",
    body: JSON.stringify({ shopId }),
  });
}

export async function detachEventPartnerShop(eventId: string, shopId: string) {
  return api(`/api/v1/events/${encodeURIComponent(eventId)}/partner-shops/${encodeURIComponent(shopId)}`, {
    method: "DELETE",
  });
}

/** Recurring Stories are exclusive to Premier Promoter (Tier 3). UI hint only; the API enforces this server-side. */
export function tierEntitlements(activeTier: OrganizerTier | string | null | undefined) {
  return {
    tier1Insights: canUnlockSection(activeTier, "TIER_1"),
    tier2Insights: canUnlockSection(activeTier, "TIER_2"),
    tier3TrendRadar: canUnlockSection(activeTier, "TIER_3"),
    recurringStories: (activeTier || "").toString().toUpperCase() === "TIER_3",
  };
}
