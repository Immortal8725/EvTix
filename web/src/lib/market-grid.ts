/**
 * Azantix Market grid helpers: price-first captions, Nearby matching, the city selector,
 * Message Seller links and the Slide-out Menu drawer rows. Pure functions so they can be unit tested.
 * Prices are always shown in South African rand (R).
 */

export const MARKET_CITY_OPTIONS = ["Pretoria", "Johannesburg", "Cape Town", "Durban"] as const;

/** "All SA" clears the city filter. */
export const ALL_SA_LABEL = "All SA";

function cleanTitle(title: string): string {
  return title.replace(/\s+/g, " ").trim();
}

/** Formats a rand amount as "R 1,600" (or "R 65.50" when there are cents). */
export function formatRandSpaced(v: number): string {
  const whole = Number.isInteger(v);
  const [intPart, dec] = (whole ? Math.round(v).toString() : v.toFixed(2)).split(".");
  const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return "R " + grouped + (dec ? "." + dec : "");
}

export type CaptionInput = {
  kind: "event" | "shop" | "resale";
  title: string;
  priceZar: number | null;
};

/**
 * Price-first single-line caption under each Market photo, e.g.
 * "R 1,600 · Sony Camera", "From R 65 · Mama's Kota", "Free · Campus Showcase".
 */
export function marketCaption(l: CaptionInput): { price: string; title: string } {
  const title = cleanTitle(l.title);
  if (l.priceZar == null || !Number.isFinite(l.priceZar)) {
    // External listings (tickets sold on the organiser's own site) carry no price in the public list.
    return { price: l.kind === "shop" ? "View" : "Tickets", title };
  }
  if (l.priceZar === 0) return { price: "Free", title };
  const prefix = l.kind === "shop" ? "From " : "";
  return { price: prefix + formatRandSpaced(l.priceZar), title };
}

function normCity(v: string | null | undefined): string {
  return (v || "").toLowerCase().replace(/\s+/g, " ").trim();
}

/** True when a listing sits in the user's selected city (used for the subtle "Nearby" badge). */
export function isNearbyListing(listingCity: string | null | undefined, selectedCity: string | null | undefined): boolean {
  const a = normCity(listingCity);
  const b = normCity(selectedCity);
  if (!a || !b) return false;
  return a === b || a.includes(b) || b.includes(a);
}

/** Cleans an @handle from a query string: "@Zan_Eli" -> "zan_eli". Returns "" when invalid. */
export function cleanHandle(raw: string | null | undefined): string {
  const h = (raw || "").trim().replace(/^@+/, "").toLowerCase();
  return /^[a-z0-9._]{1,40}$/.test(h) ? h : "";
}

/** The one-tap opener a buyer sends to a seller. */
export function sellerPrefillMessage(about: string | null | undefined): string {
  const t = cleanTitle(about || "").slice(0, 120);
  return t ? `Hi, is ${t} still available?` : "Hi, is this still available?";
}

/** Link to /messages that opens (or starts) the chat with the seller and pre-fills the opener. */
export function messageSellerHref(handle: string | null | undefined, about: string | null | undefined): string {
  const h = cleanHandle(handle);
  if (!h) return "/messages";
  const sp = new URLSearchParams();
  sp.set("to", "@" + h);
  const t = cleanTitle(about || "").slice(0, 120);
  if (t) sp.set("about", t);
  return "/messages?" + sp.toString();
}

export type MessageSellerIntent = { handle: string; draft: string };

/** Reads ?to=@handle&about=Listing from /messages. Null when there is no valid seller handle. */
export function parseMessageSellerQuery(search: string | URLSearchParams): MessageSellerIntent | null {
  const sp = typeof search === "string" ? new URLSearchParams(search) : search;
  const handle = cleanHandle(sp.get("to"));
  if (!handle) return null;
  return { handle, draft: sellerPrefillMessage(sp.get("about")) };
}

/** Reads ?draft= from a chat thread and returns a safe composer prefill (never auto-sent). */
export function readDraftParam(search: string | URLSearchParams): string {
  const sp = typeof search === "string" ? new URLSearchParams(search) : search;
  return (sp.get("draft") || "").slice(0, 500);
}

export type MenuDrawerItem = { href: string; label: string; icon: MenuDrawerIcon; adminOnly?: boolean };
export type MenuDrawerIcon =
  | "dashboard" | "messages" | "notifications" | "tickets" | "shop" | "organiser" | "communities" | "campus" | "stokvels" | "jobs" | "admin";

/** Primary rows of the Azantix Slide-out Menu drawer, one tap each. */
export const MENU_DRAWER_ITEMS: MenuDrawerItem[] = [
  { href: "/dashboard", label: "Creator Dashboard", icon: "dashboard" },
  { href: "/messages", label: "Messages", icon: "messages" },
  { href: "/account/notifications", label: "Notifications", icon: "notifications" },
  { href: "/tickets", label: "My Tickets", icon: "tickets" },
  { href: "/shops/manage", label: "My Shop / Sell on Market", icon: "shop" },
  { href: "/organizer", label: "Organiser & Creator Hub", icon: "organiser" },
  { href: "/communities", label: "Communities & Squads", icon: "communities" },
  { href: "/campus", label: "Campus Hubs", icon: "campus" },
  { href: "/stokvels", label: "Stokvels & Split-Pay", icon: "stokvels" },
  { href: "/jobs", label: "Crew & Jobs", icon: "jobs" },
  { href: "/admin", label: "Super Admin BI", icon: "admin", adminOnly: true },
];

export function isAdminRole(role: string | null | undefined, roles?: readonly string[] | null): boolean {
  const all = [role, ...(roles ?? [])].map((r) => (r || "").toLowerCase());
  return all.includes("admin") || all.includes("super_admin");
}

/** Drawer rows for this viewer: Super Admin BI only appears for admin users. */
export function menuDrawerItemsFor(role: string | null | undefined, roles?: readonly string[] | null): MenuDrawerItem[] {
  const admin = isAdminRole(role, roles);
  return MENU_DRAWER_ITEMS.filter((i) => !i.adminOnly || admin);
}

export type MenuShortcut = { href: string; label: string; imageUrl?: string | null };

export const FALLBACK_SHORTCUTS: MenuShortcut[] = [
  { href: "/explore", label: "Explore Events" },
  { href: "/market", label: "Market" },
  { href: "/tickets", label: "Tickets" },
  { href: "/shops", label: "Shops" },
];

/** Real shortcuts first (own shop, communities, squads), topped up with popular quick shortcuts. */
export function buildShortcuts(real: MenuShortcut[], max = 6): MenuShortcut[] {
  const out: MenuShortcut[] = [];
  const seen = new Set<string>();
  for (const s of [...real, ...FALLBACK_SHORTCUTS]) {
    if (!s.href || seen.has(s.href)) continue;
    seen.add(s.href);
    out.push(s);
    if (out.length >= max) break;
  }
  return out;
}
