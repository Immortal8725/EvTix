export type BiRange = "7d" | "30d" | "90d" | "all";
export type BiDataset = "revenue" | "organisers" | "payouts" | "events";

export interface BiKpis {
  grossRevenueCents: number;
  grossRevenueDeltaPct: number | null;
  platformFeesCents: number;
  ticketsSold: number;
  ticketsSoldDeltaPct: number | null;
  publishedEvents: number;
  totalEvents: number;
  totalUsers: number;
  newUsersInRange: number;
  newUsersDeltaPct: number | null;
  activeUsersInRange: number;
  pendingPayoutsCents: number;
  pendingPayoutsCount: number;
  openReportsCount: number;
  pendingApplicationsCount: number;
  openSupportCount: number;
}

export interface BiRevenuePoint {
  bucket: string;
  revenueCents: number;
  ticketsSold: number;
  ordersCount: number;
}

export interface BiCityRow {
  city: string;
  eventsCount: number;
  ticketsSold: number;
  revenueCents: number;
}

export interface BiCategoryRow {
  category: string;
  eventsCount: number;
  ticketsSold: number;
  revenueCents: number;
}

export interface BiOrganiserRow {
  organiserId: string;
  name: string;
  slug: string;
  eventsCount: number;
  ticketsSold: number;
  grossRevenueCents: number;
  payoutStatusSummary: string;
}

export interface BiPayoutStatusRow {
  status: string;
  count: number;
  amountCents: number;
}

export interface BiSystemHealth {
  dbReachable: boolean;
  dbLatencyMs: number;
  totalPosts: number;
  totalOrders: number;
  totalEvents: number;
  pendingModerationCount: number;
  pendingDeletionsCount: number;
  pendingApplicationsCount: number;
  openSupportCount: number;
  serverTimestampUtc: string;
}

export interface BiTopPoster {
  userId: string;
  displayName: string;
  handle: string;
  roleBadge: string;
  city: string;
  postsCount: number;
  reactionsReceived: number;
  commentsReceived: number;
  engagementScore: number;
}

export interface BiTrendingEvent {
  eventId: string;
  title: string;
  slug: string;
  city: string;
  venueName: string;
  category: string;
  ticketsSold: number;
  revenueCents: number;
  feedInteractions: number;
  trendScore: number;
}

export interface BiTrendingVenue {
  venueName: string;
  city: string;
  eventsCount: number;
  ticketsSold: number;
  revenueCents: number;
  activityScore: number;
}

export interface BiTrendingCity {
  city: string;
  eventsCount: number;
  ticketsSold: number;
  postsCount: number;
  interactionsCount: number;
  activityScore: number;
}

export interface BiTopPost {
  postId: string;
  authorName: string;
  authorHandle: string;
  roleBadge: string;
  city: string;
  captionPreview: string;
  reactionsCount: number;
  commentsCount: number;
  createdAt: string;
}

export interface BiTrending {
  topPosters: BiTopPoster[];
  trendingEvents: BiTrendingEvent[];
  trendingVenues: BiTrendingVenue[];
  trendingCities: BiTrendingCity[];
  topPosts: BiTopPost[];
}

export interface BiOverview {
  range: BiRange;
  city: string | null;
  superAdmin: boolean;
  generatedAtUtc: string;
  kpis: BiKpis;
  revenueSeries: BiRevenuePoint[];
  eventsByCity: BiCityRow[];
  eventsByCategory: BiCategoryRow[];
  topOrganisers: BiOrganiserRow[];
  payoutPipeline: BiPayoutStatusRow[];
  systemHealth: BiSystemHealth;
  trending: BiTrending;
  powerBiEmbedUrl: string | null;
}

export const BI_RANGES: { value: BiRange; label: string }[] = [
  { value: "7d", label: "7D" },
  { value: "30d", label: "30D" },
  { value: "90d", label: "90D" },
  { value: "all", label: "All time" },
];

export const BI_DATASETS: { value: BiDataset; label: string }[] = [
  { value: "revenue", label: "Revenue" },
  { value: "organisers", label: "Organisers" },
  { value: "payouts", label: "Payouts" },
  { value: "events", label: "Events" },
];

const ALLOWED_POWERBI_HOSTS = new Set(["app.powerbi.com", "app.fabric.microsoft.com"]);

/** Format cents as South African Rand (e.g. R 12 450 or R 12 450.50). */
export function formatZarCents(cents: number | null | undefined): string {
  const safe = typeof cents === "number" && Number.isFinite(cents) ? cents : 0;
  const rands = safe / 100;
  const hasCents = Math.abs(safe % 100) !== 0;
  const formatted = new Intl.NumberFormat("en-ZA", {
    minimumFractionDigits: hasCents ? 2 : 0,
    maximumFractionDigits: hasCents ? 2 : 0,
  }).format(rands);
  return `R ${formatted}`;
}

/** Compact ZAR formatter for chart axes (e.g. R 0, R 450, R 12.5k, R 1.4M). */
export function formatCompactZarCents(cents: number): string {
  const rands = (Number.isFinite(cents) ? cents : 0) / 100;
  const abs = Math.abs(rands);
  if (abs >= 1_000_000) return `R ${(rands / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `R ${(rands / 1_000).toFixed(abs >= 10_000 ? 0 : 1)}k`;
  return `R ${Math.round(rands)}`;
}

export function formatCount(n: number | null | undefined): string {
  const safe = typeof n === "number" && Number.isFinite(n) ? n : 0;
  return new Intl.NumberFormat("en-ZA").format(safe);
}

export function formatDelta(delta: number | null | undefined): { label: string; tone: "up" | "down" | "flat" } {
  if (delta == null || !Number.isFinite(delta)) {
    return { label: "—", tone: "flat" };
  }
  if (delta > 0) return { label: `+${delta.toFixed(1)}%`, tone: "up" };
  if (delta < 0) return { label: `${delta.toFixed(1)}%`, tone: "down" };
  return { label: "0.0%", tone: "flat" };
}

/** Format an ISO-8601 UTC timestamp in South Africa Standard Time (Africa/Johannesburg). */
export function formatSastTimestamp(isoUtc: string | null | undefined): string {
  if (!isoUtc) return "—";
  const d = new Date(isoUtc);
  if (Number.isNaN(d.getTime())) return "—";
  const formatted = new Intl.DateTimeFormat("en-ZA", {
    timeZone: "Africa/Johannesburg",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);
  return `${formatted} SAST`;
}

/** Client-side mirror of the server HTTPS allowlist for Microsoft Power BI / Fabric embed URLs. */
export function validatePowerBiUrl(raw: string): { ok: true; url: string | null } | { ok: false; error: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { ok: true, url: null };
  if (trimmed.length > 2000) return { ok: false, error: "URL is too long." };
  if (/\s/.test(trimmed)) return { ok: false, error: "URL must not contain spaces." };
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") {
      return { ok: false, error: "Power BI embed URL must start with https://" };
    }
    if (!ALLOWED_POWERBI_HOSTS.has(parsed.hostname.toLowerCase())) {
      return { ok: false, error: "Host must be app.powerbi.com or app.fabric.microsoft.com" };
    }
    return { ok: true, url: trimmed };
  } catch {
    return { ok: false, error: "Enter a valid Microsoft Power BI embed URL." };
  }
}

export type OrganiserSortKey = "grossRevenueCents" | "ticketsSold" | "eventsCount" | "name";

export function filterAndSortOrganisers(
  rows: BiOrganiserRow[],
  query: string,
  sortBy: OrganiserSortKey,
  dir: "asc" | "desc",
): BiOrganiserRow[] {
  const q = query.trim().toLowerCase();
  const filtered = q
    ? rows.filter((r) => r.name.toLowerCase().includes(q) || r.slug.toLowerCase().includes(q) || r.payoutStatusSummary.toLowerCase().includes(q))
    : [...rows];
  filtered.sort((a, b) => {
    let cmp = 0;
    if (sortBy === "name") {
      cmp = a.name.localeCompare(b.name);
    } else {
      cmp = a[sortBy] - b[sortBy];
    }
    return dir === "asc" ? cmp : -cmp;
  });
  return filtered;
}

export function buildBiOverviewUrl(range: BiRange, city: string): string {
  const params = new URLSearchParams({ range });
  if (city && city !== "all") params.set("city", city);
  return `/api/v1/admin/bi/overview?${params.toString()}`;
}

export function buildBiExportUrl(dataset: BiDataset, range: BiRange, city: string): string {
  const params = new URLSearchParams({ dataset, range });
  if (city && city !== "all") params.set("city", city);
  return `/api/v1/admin/bi/export.csv?${params.toString()}`;
}
