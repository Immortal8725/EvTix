import { api } from "./api";

export type BookingRequestStatus = "PENDING" | "ACCEPTED" | "DECLINED" | "CANCELED";
export type BookingRequestDirection = "INCOMING" | "OUTGOING";

export type BookingRequestItem = {
  id: string;
  shopId: string;
  shopName: string;
  shopSlug: string;
  shopType: string;
  itemId?: string | null;
  requesterUserId: string;
  requesterHandle?: string | null;
  requesterName?: string | null;
  requesterAvatar?: string | null;
  providerUserId: string;
  providerHandle?: string | null;
  providerName?: string | null;
  providerAvatar?: string | null;
  direction: BookingRequestDirection;
  serviceTitle: string;
  requestedDate?: string | null;
  city: string;
  budgetCents?: number | null;
  notes: string;
  status: BookingRequestStatus;
  providerNote: string;
  threadId?: string | null;
  createdAt: string;
  updatedAt: string;
};

export type BookingRequestsResponse = {
  incoming: BookingRequestItem[];
  outgoing: BookingRequestItem[];
  requests: BookingRequestItem[];
  pendingIncomingCount: number;
};

export type CreateBookingRequestInput = {
  shopId: string;
  itemId?: string | null;
  serviceTitle: string;
  requestedDate?: string | null;
  city?: string;
  budgetCents?: number | null;
  notes?: string;
};

export type BookingRequestMutationResponse = {
  request: BookingRequestItem;
  threadId?: string | null;
};

export type RespondBookingRequestInput = {
  status: "ACCEPTED" | "DECLINED" | "CANCELED";
  providerNote?: string;
};

export function bookingStatusLabel(status: BookingRequestStatus | string): string {
  switch (String(status).toUpperCase()) {
    case "ACCEPTED":
      return "Accepted";
    case "DECLINED":
      return "Declined";
    case "CANCELED":
    case "CANCELLED":
      return "Cancelled";
    default:
      return "Pending";
  }
}

export function bookingStatusPillClass(status: BookingRequestStatus | string): string {
  switch (String(status).toUpperCase()) {
    case "ACCEPTED":
      return "border-[#059669]/40 bg-[#059669]/15 text-[#047857] dark:text-[#34d399]";
    case "DECLINED":
      return "border-[var(--danger)]/40 bg-[var(--danger)]/10 text-[var(--danger)]";
    case "CANCELED":
    case "CANCELLED":
      return "border-line bg-[var(--surface)] text-muted";
    default:
      return "border-gold/45 bg-gold/15 text-[var(--gold-text)]";
  }
}

/** Parses a Rand string like "1500", "R 1 500", or "1,500.50" into integer cents, or null when empty. */
export function parseRandsToCents(raw: string): number | null {
  const cleaned = raw.trim().replace(/^R/i, "").replace(/[\s,]+/g, "");
  if (!cleaned) return null;
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num < 0) return null;
  return Math.round(num * 100);
}

export function formatBudgetZar(cents?: number | null): string {
  if (cents == null || !Number.isFinite(cents)) return "";
  const whole = Math.floor(cents / 100);
  const rem = Math.abs(Math.round(cents % 100));
  const grouped = whole.toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return rem === 0 ? `R${grouped}` : `R${grouped}.${String(rem).padStart(2, "0")}`;
}

export function formatBookingDate(isoDate?: string | null): string {
  if (!isoDate) return "";
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate.trim());
  if (!match) return isoDate;
  const dt = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  if (Number.isNaN(dt.getTime())) return isoDate;
  return dt.toLocaleDateString("en-ZA", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function canProviderRespond(req: Pick<BookingRequestItem, "direction" | "status">): boolean {
  return req.direction === "INCOMING" && req.status === "PENDING";
}

export function canRequesterCancel(req: Pick<BookingRequestItem, "direction" | "status">): boolean {
  return req.direction === "OUTGOING" && req.status === "PENDING";
}

export async function createBookingRequest(
  input: CreateBookingRequestInput,
): Promise<BookingRequestMutationResponse> {
  return api<BookingRequestMutationResponse>("/api/v1/booking-requests", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function fetchBookingRequests(params?: {
  peerUserId?: string;
  shopId?: string;
}): Promise<BookingRequestsResponse> {
  const qs = new URLSearchParams();
  if (params?.peerUserId) qs.set("peerUserId", params.peerUserId);
  if (params?.shopId) qs.set("shopId", params.shopId);
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return api<BookingRequestsResponse>(`/api/v1/booking-requests${suffix}`);
}

export async function respondBookingRequest(
  id: string,
  input: RespondBookingRequestInput,
): Promise<BookingRequestMutationResponse> {
  return api<BookingRequestMutationResponse>(`/api/v1/booking-requests/${encodeURIComponent(id)}/respond`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export const PREVIEW_BOOKING_REQUESTS: BookingRequestItem[] = [
  {
    id: "br-sample-1",
    shopId: "sample-shop-1",
    shopName: "Kasi Lens Studio",
    shopSlug: "kasi-lens-studio",
    shopType: "SERVICES",
    itemId: null,
    requesterUserId: "u1",
    requesterHandle: "rebecca_d",
    requesterName: "Rebecca Dhlamini",
    requesterAvatar: null,
    providerUserId: "me",
    providerHandle: "sandile_za",
    providerName: "Sandile",
    providerAvatar: null,
    direction: "INCOMING",
    serviceTitle: "Full-Day Event Photography & Reels",
    requestedDate: "2027-01-16",
    city: "Johannesburg",
    budgetCents: 450000,
    notes: "21st birthday rooftop celebration in Maboneng, 90 guests, 14:00 to 21:00.",
    status: "PENDING",
    providerNote: "",
    threadId: "t1",
    createdAt: new Date(Date.now() - 45 * 60 * 1000).toISOString(),
    updatedAt: new Date(Date.now() - 45 * 60 * 1000).toISOString(),
  },
  {
    id: "br-sample-2",
    shopId: "sample-shop-2",
    shopName: "Mama Nomsa Catering",
    shopSlug: "mama-nomsa-catering",
    shopType: "CATERING",
    itemId: null,
    requesterUserId: "me",
    requesterHandle: "sandile_za",
    requesterName: "Sandile",
    requesterAvatar: null,
    providerUserId: "u2",
    providerHandle: "zenani_z",
    providerName: "Zenani Zan",
    providerAvatar: null,
    direction: "OUTGOING",
    serviceTitle: "Executive Shisa Nyama Platter (40 guests)",
    requestedDate: "2027-01-24",
    city: "Pretoria",
    budgetCents: 320000,
    notes: "Office year-kickoff lunch in Menlyn, delivery by 12:30.",
    status: "ACCEPTED",
    providerNote: "Date confirmed! We will deliver warm by 12:15.",
    threadId: "t2",
    createdAt: new Date(Date.now() - 18 * 60 * 60 * 1000).toISOString(),
    updatedAt: new Date(Date.now() - 6 * 60 * 60 * 1000).toISOString(),
  },
];
