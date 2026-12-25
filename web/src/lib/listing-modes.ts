/**
 * Separates Services from Shops across Azantix.
 *
 * Both live in the same backend model (`/api/v1/shops`), told apart by `shopType`:
 * - Services: `shopType === "SERVICES"` (DJs, photography, beauty, trades, tutoring & skills)
 * - Shops:    `"FOOD_MENU" | "PRODUCTS" | "CATERING"` (food menus, catering, fashion, merch & goods)
 *
 * Pure data and helpers so the management pages, directories and unit tests share one source of truth.
 */

export type ListingMode = "services" | "shops";

export const SERVICES_MANAGE_PATH = "/services/manage";
export const SHOPS_MANAGE_PATH = "/shops/manage";
export const SERVICES_BROWSE_PATH = "/services";
export const SHOPS_BROWSE_PATH = "/shops";

export type ShopTypeLike = { shopType?: string | null };

/** True when a profile/listing is a Services profile rather than a Shop. */
export function isServiceProfile(p: ShopTypeLike | null | undefined): boolean {
  return (p?.shopType || "").toUpperCase() === "SERVICES";
}

/** Profiles that belong on this management page. Nothing is deleted; the other mode shows the rest. */
export function filterProfilesForMode<T extends ShopTypeLike>(profiles: readonly T[] | null | undefined, mode: ListingMode): T[] {
  return (profiles ?? []).filter((p) => (mode === "services" ? isServiceProfile(p) : !isServiceProfile(p)));
}

/** Where the owner manages this profile: Services profiles go to /services/manage, Shops to /shops/manage. */
export function managePathForProfile(p: ShopTypeLike | null | undefined): string {
  return isServiceProfile(p) ? SERVICES_MANAGE_PATH : SHOPS_MANAGE_PATH;
}

/** Public directory a profile belongs to. */
export function browsePathForProfile(p: ShopTypeLike | null | undefined): string {
  return isServiceProfile(p) ? SERVICES_BROWSE_PATH : SHOPS_BROWSE_PATH;
}

export type ListingManagerCopy = {
  mode: ListingMode;
  managePath: string;
  browsePath: string;
  backLabel: string;
  eyebrow: string;
  title: string;
  manageTitlePrefix: string;
  intro: string;
  loading: string;
  signedOutTitle: string;
  signedOutBody: string;
  profileHeading: string;
  nameLabel: string;
  namePlaceholder: string;
  typeLabel: string;
  logoLabel: string;
  aboutLabel: string;
  aboutPlaceholder: string;
  areasLabel: string;
  phoneLabel: string;
  capacityHeading: string;
  urgentLabel: string;
  createCta: string;
  saveCta: string;
  createdNotice: string;
  updatedNotice: string;
  loadError: string;
  saveError: string;
  itemsHeading: string;
  addItemHeading: string;
  itemNameLabel: string;
  itemNamePlaceholder: string;
  itemPhotoLabel: string;
  addItemCta: string;
  itemAddedNotice: string;
  postHeadingPrefix: string;
  postBody: string;
  postPlaceholder: string;
  postCta: string;
  postNotice: string;
  viewLiveLabel: string;
  /** Link across to the other mode. */
  crossLinkLabel: string;
  crossLinkHref: string;
};

export const LISTING_MANAGER_COPY: Record<ListingMode, ListingManagerCopy> = {
  services: {
    mode: "services",
    managePath: SERVICES_MANAGE_PATH,
    browsePath: SERVICES_BROWSE_PATH,
    backLabel: "Back to Services",
    eyebrow: "Services & Skills",
    title: "My Services",
    manageTitlePrefix: "Manage ",
    intro: "Offer your skills on Azantix: DJs, photography, beauty, trades, tutoring and more. Add your services, rates and availability.",
    loading: "Loading your Services…",
    signedOutTitle: "Offer your services on Azantix",
    signedOutBody: "Sign in to create your service profile, add your services and rates, set your availability, and post updates.",
    profileHeading: "1. Service Profile & Availability",
    nameLabel: "Business or provider name",
    namePlaceholder: "e.g. Tshepo Photography or Lerato Braids",
    typeLabel: "Service type",
    logoLabel: "Profile logo",
    aboutLabel: "About your service",
    aboutPlaceholder: "What services do you offer, and what sets your work apart?",
    areasLabel: "Service areas",
    phoneLabel: "WhatsApp or phone (for booking enquiries)",
    capacityHeading: "Availability & Lead Time (optional)",
    urgentLabel: "Available for urgent or same-day bookings",
    createCta: "Create service profile",
    saveCta: "Save service changes",
    createdNotice: "Your service profile is now live on Azantix Services!",
    updatedNotice: "Service profile updated.",
    loadError: "Could not load your services.",
    saveError: "Could not save your service profile.",
    itemsHeading: "2. Your Services & Rates",
    addItemHeading: "Add a service",
    itemNameLabel: "Service name",
    itemNamePlaceholder: "e.g. Skin Fade, 2-hour DJ set or Bridal Makeup",
    itemPhotoLabel: "Service photo (optional)",
    addItemCta: "Add a service",
    itemAddedNotice: "Service added to your price list.",
    postHeadingPrefix: "3. Publish a Post as ",
    postBody: "Your name and service link appear automatically with a subtle badge in the Azantix Posts feed.",
    postPlaceholder: "Share recent work, new packages, or this week's availability…",
    postCta: "Publish Service Post",
    postNotice: "Published to the Azantix Posts feed with your Services badge.",
    viewLiveLabel: "View live service page →",
    crossLinkLabel: "Manage your Shop →",
    crossLinkHref: SHOPS_MANAGE_PATH,
  },
  shops: {
    mode: "shops",
    managePath: SHOPS_MANAGE_PATH,
    browsePath: SHOPS_BROWSE_PATH,
    backLabel: "Back to Shops",
    eyebrow: "Shops",
    title: "My Shop",
    manageTitlePrefix: "Manage ",
    intro: "Sell food menus, catering, fashion, merch and local goods from your Azantix shop.",
    loading: "Loading your Shop workspace…",
    signedOutTitle: "Open your Shop on Azantix",
    signedOutBody: "Sign in to open your shop, list your food menu or products, enable urgent catering readiness, and post updates.",
    profileHeading: "1. Shop Profile & Catering Capacity",
    nameLabel: "Shop or business name",
    namePlaceholder: "e.g. Kasi Flame Catering",
    typeLabel: "Shop type",
    logoLabel: "Shop logo",
    aboutLabel: "About your shop",
    aboutPlaceholder: "What do you make or sell, and what sets you apart?",
    areasLabel: "Surrounding areas covered",
    phoneLabel: "WhatsApp or business phone (for order inquiries)",
    capacityHeading: "Catering & Bulk Turnaround (optional)",
    urgentLabel: "Available for urgent backup catering (e.g. 300 guests in 3 hours)",
    createCta: "Open a shop",
    saveCta: "Save shop changes",
    createdNotice: "Your shop is now live on Azantix!",
    updatedNotice: "Shop details updated.",
    loadError: "Could not load your shop.",
    saveError: "Could not save shop.",
    itemsHeading: "2. Menu Items & Products",
    addItemHeading: "Add a product or menu item",
    itemNameLabel: "Product or menu item name",
    itemNamePlaceholder: "e.g. Shisanyama Buffet or Kota Special",
    itemPhotoLabel: "Menu / item photo (optional)",
    addItemCta: "Add a product or menu item",
    itemAddedNotice: "Item added to your menu / product list.",
    postHeadingPrefix: "3. Publish a Post as ",
    postBody: "Your name and shop link appear automatically with a subtle role badge in the Azantix Posts feed.",
    postPlaceholder: "Share today's specials, menu photos, or urgent catering availability…",
    postCta: "Publish Shop Post",
    postNotice: "Published to the Azantix Posts feed with your Shop badge.",
    viewLiveLabel: "View live storefront →",
    crossLinkLabel: "Offering a skill or service? Go to My Services →",
    crossLinkHref: SERVICES_MANAGE_PATH,
  },
};

/** Shop types offered when creating or editing in each mode. */
export const SHOP_TYPE_OPTIONS: Record<ListingMode, { value: "FOOD_MENU" | "CATERING" | "SERVICES" | "PRODUCTS"; label: string }[]> = {
  services: [{ value: "SERVICES", label: "Services & Skills" }],
  shops: [
    { value: "CATERING", label: "Catering (events & bulk)" },
    { value: "FOOD_MENU", label: "Food & Menu (kitchen / stall)" },
    { value: "PRODUCTS", label: "Products, Fashion & Merch" },
  ],
};

/** Market categories offered for new items in each mode. */
export const MODE_MARKET_CATEGORIES: Record<ListingMode, readonly string[]> = {
  services: ["services", "beauty", "catering"],
  shops: ["food", "catering", "fashion", "goods"],
};

/** Default pricing unit for a new item in each mode. */
export function defaultPricingUnitForMode(mode: ListingMode): "PER_SESSION" | "PER_ITEM" {
  return mode === "services" ? "PER_SESSION" : "PER_ITEM";
}

/** Default profile type for a new profile in each mode. */
export function defaultShopTypeForMode(mode: ListingMode): "SERVICES" | "CATERING" {
  return mode === "services" ? "SERVICES" : "CATERING";
}

/** Rows in the Market "Sell" sheet, with Services and Shops kept separate. */
export const MARKET_SELL_OPTIONS = [
  { href: SERVICES_MANAGE_PATH, label: "Offer a service", hint: "DJs, photography, beauty, trades, tutoring & skills", icon: "service" },
  { href: SHOPS_MANAGE_PATH, label: "Sell from a shop", hint: "Food menus, catering, fashion, merch & local goods", icon: "shop" },
  { href: "/organizer/events/new", label: "Create an event", hint: "Launch tickets for your event", icon: "event" },
  { href: "/resale", label: "Resell a ticket", hint: "See fan resale, then list yours from My Tickets", icon: "resale" },
] as const;
