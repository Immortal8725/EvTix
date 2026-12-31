import { api } from "./api";

export type RsvpKind = "PARTY" | "RESTAURANT";
export type RsvpVisibility = "INVITE_ONLY" | "PUBLIC";
export type RsvpStatus = "GOING" | "MAYBE" | "DECLINED" | "INVITED" | "WAITLIST";
export type SeatingMode = "PICK_YOUR_OWN" | "HOST_ASSIGNED";
export type RequestStatus = "NONE" | "PENDING" | "APPROVED" | "DECLINED";

export type RsvpTableSpec = {
  name: string;
  capacity: number;
  offThemeGroup?: boolean;
};

export type RsvpGathering = {
  sector?: string | null;
  subCategory?: string | null;
  serviceSchedule?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  mapsUrl?: string | null;
  id: string;
  slug: string;
  hostUserId: string;
  shopId?: string | null;
  shopSlug?: string | null;
  shopName?: string | null;
  kind: RsvpKind;
  title: string;
  description: string;
  posterUrl?: string | null;
  venueName: string;
  city: string;
  eventDate?: string | null;
  themeLabel: string;
  visibility: RsvpVisibility;
  maxCapacity?: number | null;
  seatingMode?: SeatingMode | null;
  inviteCode?: string | null;
  invitePath?: string | null;
  hostHandle?: string | null;
  hostName?: string | null;
  hostAvatar?: string | null;
  /** Public gatherings / churches only: private and invite-only gatherings are never rated. */
  rateable?: boolean;
  averageRating?: number | null;
  ratingCount?: number | null;
  /** Verified badge (V85) when the linked restaurant or church profile is admin-verified. */
  isVerified?: boolean;
  createdAt?: string | null;
  // Optional summary fields on /mine
  tableCount?: number;
  goingCount?: number;
  pendingRequestsCount?: number;
  offThemeCount?: number;
  myRsvpStatus?: RsvpStatus | null;
  myComplyingWithTheme?: boolean | null;
  myRequestStatus?: RequestStatus | null;
  myPartySize?: number | null;
  myReservationTime?: string | null;
  myTableName?: string | null;
};

export type RsvpGuest = {
  id: string;
  userId?: string | null;
  guestName: string;
  guestHandle?: string | null;
  avatarUrl?: string | null;
  rsvpStatus: RsvpStatus;
  complyingWithTheme?: boolean | null;
  partySize: number;
  reservationTime?: string | null;
  tableId?: string | null;
  tableName?: string | null;
  requestedTableId?: string | null;
  requestedTableName?: string | null;
  requestStatus: RequestStatus;
  note: string;
  isFriend: boolean;
  showNameToGuests?: boolean;
  privateGuest?: boolean;
  updatedAt?: string | null;
};

export type RsvpTable = {
  id: string;
  name: string;
  capacity: number;
  offThemeGroup: boolean;
  sortOrder: number;
  seatedSeats: number;
  remainingSeats: number;
  friendsHereCount: number;
  friendNames: string[];
  guests: RsvpGuest[];
};

export type RsvpStats = {
  goingCount: number;
  maybeCount: number;
  declinedCount: number;
  invitedCount: number;
  complyingCount: number;
  offThemeCount: number;
  pendingRequestsCount: number;
  waitlistCount?: number;
};

export type RsvpDetailResponse = {
  gathering: RsvpGathering;
  isHost: boolean;
  tables: RsvpTable[];
  guests: RsvpGuest[];
  pendingRequests: RsvpGuest[];
  myGuest: RsvpGuest | null;
  stats: RsvpStats;
};

export type RsvpMineResponse = {
  hosted: RsvpGathering[];
  invited: RsvpGathering[];
};

export type RsvpShopResponse =
  | { enabled: false }
  | ({ enabled: true } & RsvpDetailResponse);

/** Splits comma/space/newline separated @handles into clean lowercase unique handles. */
export function parseHandlesInput(raw: string): string[] {
  if (!raw) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const part of raw.split(/[\s,;]+/)) {
    const clean = part.trim().replace(/^@+/, "").toLowerCase();
    if (!clean || !/^[a-z0-9._]{1,40}$/.test(clean) || seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
  }
  return out;
}

/** Builds quick starter table rows (e.g. 4 tables x 8 seats). */
export function buildPresetTables(count: number, seatsPerTable: number): RsvpTableSpec[] {
  const safeCount = Math.max(0, Math.min(20, Math.floor(count)));
  const safeSeats = Math.max(1, Math.min(50, Math.floor(seatsPerTable)));
  return Array.from({ length: safeCount }, (_, i) => ({
    name: `Table ${i + 1}`,
    capacity: safeSeats,
    offThemeGroup: false,
  }));
}

/** Default restaurant/lounge starter tables for 20-second setup in My Shop. */
export const DEFAULT_RESTAURANT_TABLES: RsvpTableSpec[] = [
  { name: "Patio 4-Seater", capacity: 4, offThemeGroup: false },
  { name: "Main Dining 6-Seater", capacity: 6, offThemeGroup: false },
  { name: "VIP Booth 8-Seater", capacity: 8, offThemeGroup: false },
];

export function formatSeatSummary(seated: number, capacity: number): string {
  return `${Math.max(0, seated)} / ${Math.max(1, capacity)} seats`;
}

export function buildInviteUrl(invitePath: string | null | undefined, origin?: string): string {
  const path = invitePath || "/rsvp";
  if (path.startsWith("http://") || path.startsWith("https://")) return path;
  const base =
    origin ??
    (typeof window !== "undefined" && window.location?.origin
      ? window.location.origin
      : "https://www.azantix.co.za");
  return base.replace(/\/+$/, "") + (path.startsWith("/") ? path : "/" + path);
}

export function buildWhatsAppShareUrl(
  title: string,
  inviteUrl: string,
  themeLabel?: string | null,
): string {
  const parts = [`You're invited to ${title}!`];
  if (themeLabel && themeLabel.trim()) {
    parts.push(`Theme / Dress code: ${themeLabel.trim()}`);
  }
  parts.push(`RSVP & choose a table: ${inviteUrl}`);
  return `https://wa.me/?text=${encodeURIComponent(parts.join("\n"))}`;
}

export function formatRsvpDate(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("en-ZA", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Africa/Johannesburg",
  }).format(d);
}

export function createRsvpGathering(body: {
  kind?: RsvpKind;
  shopId?: string | null;
  title: string;
  description?: string;
  posterUrl?: string | null;
  venueName?: string;
  city?: string;
  eventDate?: string | null;
  themeLabel?: string;
  visibility?: RsvpVisibility;
  initialTables?: RsvpTableSpec[];
  tableCount?: number;
  seatsPerTable?: number;
  maxCapacity?: number | null;
  seatingMode?: SeatingMode;
  sector?: string | null;
  subCategory?: string | null;
  serviceSchedule?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  mapsUrl?: string | null;
}) {
  return api<RsvpDetailResponse>("/api/v1/rsvp", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function fetchMyRsvps() {
  return api<RsvpMineResponse>("/api/v1/rsvp/mine");
}

export function fetchShopReservations(shopId: string) {
  return api<RsvpShopResponse>(`/api/v1/rsvp/shop/${encodeURIComponent(shopId)}`);
}

export function fetchRsvpBySlug(slug: string, code?: string | null) {
  const qs = code ? `?code=${encodeURIComponent(code)}` : "";
  return api<RsvpDetailResponse>(`/api/v1/rsvp/${encodeURIComponent(slug)}${qs}`);
}

export function respondToRsvp(
  gatheringId: string,
  body: {
    rsvpStatus: "GOING" | "MAYBE" | "DECLINED";
    complyingWithTheme?: boolean | null;
    partySize?: number;
    reservationTime?: string | null;
    note?: string;
    requestedTableId?: string | null;
    inviteCode?: string | null;
    showNameToGuests?: boolean | null;
  },
) {
  return api<{ guest: RsvpGuest; waitlisted?: boolean; message?: string }>(`/api/v1/rsvp/${encodeURIComponent(gatheringId)}/respond`, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function requestRsvpTable(
  gatheringId: string,
  body: { tableId: string; note?: string; inviteCode?: string | null },
) {
  return api<{ guest: RsvpGuest; waitlisted?: boolean; seated?: boolean; message?: string }>(`/api/v1/rsvp/${encodeURIComponent(gatheringId)}/table-request`, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function decideRsvpGuest(
  gatheringId: string,
  guestId: string,
  body: { action: "APPROVE" | "DECLINE" | "ASSIGN" | "PROMOTE"; tableId?: string | null },
) {
  return api<{ guest: RsvpGuest }>(
    `/api/v1/rsvp/${encodeURIComponent(gatheringId)}/guests/${encodeURIComponent(guestId)}/decision`,
    {
      method: "POST",
      body: JSON.stringify(body),
    },
  );
}

export function groupOffThemeGuests(gatheringId: string) {
  return api<{ table: { id: string; name: string; capacity: number; offThemeGroup: boolean }; movedCount: number }>(
    `/api/v1/rsvp/${encodeURIComponent(gatheringId)}/group-off-theme`,
    { method: "POST" },
  );
}

export function inviteRsvpFriends(gatheringId: string, handles: string[]) {
  return api<{ invited: string[]; notFound: string[]; invitePath: string }>(
    `/api/v1/rsvp/${encodeURIComponent(gatheringId)}/invite`,
    {
      method: "POST",
      body: JSON.stringify({ handles }),
    },
  );
}

export function addRsvpTable(
  gatheringId: string,
  body: { name: string; capacity: number; offThemeGroup?: boolean },
) {
  return api<{ table: RsvpTable }>(`/api/v1/rsvp/${encodeURIComponent(gatheringId)}/tables`, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export const POPIA_NOTICE = "Your details are only used by your host to manage this event (POPIA).";
export const FREE_STYLE_HELPER =
  "Doing your own thing? No stress — the host can group you with the Free Style crew.";
export const WAITLIST_MESSAGE = "Event is full — you're on the waitlist!";

/** Button copy for claiming or requesting a table, based on seating mode. */
export function tableActionLabel(
  seatingMode: SeatingMode | null | undefined,
  friendsHereCount = 0,
): string {
  if (seatingMode === "HOST_ASSIGNED") {
    return friendsHereCount > 0 ? "Request to sit with friends" : "Request this table";
  }
  return friendsHereCount > 0 ? "Claim a seat with friends" : "Claim a seat";
}

export function themeChoiceLabels(): { yes: string; no: string } {
  return { yes: "Dressing to theme", no: "Doing my own thing" };
}
