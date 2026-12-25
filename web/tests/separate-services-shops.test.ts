import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  LISTING_MANAGER_COPY,
  MARKET_SELL_OPTIONS,
  MODE_MARKET_CATEGORIES,
  SHOP_TYPE_OPTIONS,
  browsePathForProfile,
  defaultPricingUnitForMode,
  defaultShopTypeForMode,
  filterProfilesForMode,
  isServiceProfile,
  managePathForProfile,
} from "../src/lib/listing-modes";
import { MENU_DRAWER_ITEMS, menuDrawerItemsFor } from "../src/lib/market-grid";
import { isPrivatePath } from "../src/lib/private-paths";

const src = (p: string) => readFileSync(join(__dirname, "..", "..", "src", p), "utf8");
const exists = (p: string) => existsSync(join(__dirname, "..", "..", "src", p));

const profiles = [
  { id: "1", name: "Kasi Flame Catering", shopType: "CATERING" },
  { id: "2", name: "Tshepo Photography", shopType: "SERVICES" },
  { id: "3", name: "Kota Kings", shopType: "FOOD_MENU" },
  { id: "4", name: "Lerato Braids", shopType: "services" },
  { id: "5", name: "Hamper House", shopType: "PRODUCTS" },
];

test("Services and Shops profiles are told apart by shopType and nothing is dropped", () => {
  assert.equal(isServiceProfile({ shopType: "SERVICES" }), true);
  assert.equal(isServiceProfile({ shopType: "CATERING" }), false);
  assert.equal(isServiceProfile(null), false);
  const services = filterProfilesForMode(profiles, "services");
  const shops = filterProfilesForMode(profiles, "shops");
  assert.deepEqual(services.map((p) => p.id), ["2", "4"]);
  assert.deepEqual(shops.map((p) => p.id), ["1", "3", "5"]);
  assert.equal(services.length + shops.length, profiles.length);
  assert.deepEqual(filterProfilesForMode(null, "shops"), []);
  assert.equal(managePathForProfile({ shopType: "SERVICES" }), "/services/manage");
  assert.equal(managePathForProfile({ shopType: "PRODUCTS" }), "/shops/manage");
  assert.equal(browsePathForProfile({ shopType: "SERVICES" }), "/services");
  assert.equal(browsePathForProfile({ shopType: "FOOD_MENU" }), "/shops");
});

test("/services/manage uses service-first copy and defaults, with no shop wording", () => {
  const c = LISTING_MANAGER_COPY.services;
  assert.equal(c.title, "My Services");
  assert.equal(c.createCta, "Create service profile");
  assert.equal(c.addItemCta, "Add a service");
  assert.equal(c.nameLabel, "Business or provider name");
  assert.equal(c.aboutLabel, "About your service");
  assert.equal(c.areasLabel, "Service areas");
  assert.equal(c.crossLinkHref, "/shops/manage");
  assert.match(c.crossLinkLabel, /Manage your Shop/);
  for (const v of Object.values(c)) assert.doesNotMatch(String(v).replace(/Manage your Shop/, "").replace("/shops/manage", ""), /\bshop\b/i, String(v));
  assert.equal(defaultShopTypeForMode("services"), "SERVICES");
  assert.equal(defaultPricingUnitForMode("services"), "PER_SESSION");
  assert.deepEqual([...MODE_MARKET_CATEGORIES.services], ["services", "beauty", "catering"]);
  assert.deepEqual(SHOP_TYPE_OPTIONS.services.map((o) => o.value), ["SERVICES"]);
});

test("/shops/manage uses shop-first copy and only shop types", () => {
  const c = LISTING_MANAGER_COPY.shops;
  assert.equal(c.title, "My Shop");
  assert.equal(c.createCta, "Open a shop");
  assert.equal(c.addItemCta, "Add a product or menu item");
  assert.equal(c.crossLinkHref, "/services/manage");
  assert.match(c.crossLinkLabel, /Go to My Services/);
  assert.deepEqual(SHOP_TYPE_OPTIONS.shops.map((o) => o.value), ["CATERING", "FOOD_MENU", "PRODUCTS"]);
  assert.equal(defaultPricingUnitForMode("shops"), "PER_ITEM");
  assert.ok(!MODE_MARKET_CATEGORIES.shops.includes("services"));
});

test("management routes exist and share the mode-aware component", () => {
  assert.ok(exists("app/services/manage/page.tsx"));
  assert.ok(exists("app/services/page.tsx"));
  assert.ok(exists("app/shops/manage/page.tsx"));
  assert.ok(exists("app/shops/page.tsx"));
  assert.ok(exists("app/shops/[slug]/page.tsx"));
  assert.match(src("app/services/manage/page.tsx"), /<ListingManager mode="services" \/>/);
  assert.match(src("app/shops/manage/page.tsx"), /<ListingManager mode="shops" \/>/);
  const manager = src("components/listing-manager.tsx");
  assert.match(manager, /filterProfilesForMode\(all, mode\)/);
  assert.match(manager, /otherModeProfiles\.length > 0/);
  assert.match(manager, /isServices \? \("SERVICES" as ShopType\) : shopType/);
  assert.match(src("app/services/page.tsx"), /<ShopsDirectory directory="services" \/>/);
});

test("/services and /shops directories keep Services and Shops separate", () => {
  const dir = src("components/shops-directory.tsx");
  assert.match(dir, /"Services & Skills"/);
  assert.match(dir, /"Shops & Catering"/);
  assert.doesNotMatch(dir, /Shops, Services &amp; Catering/);
  assert.match(dir, /Offer a service/);
  assert.match(dir, /Open a shop/);
  assert.match(dir, /Looking for food or products\? Browse Shops →/);
  assert.match(dir, /Browse Services/);
  assert.match(dir, /href="\/services"/);
  assert.doesNotMatch(dir, /label: "Services & Skills"/);
});

test("Market Sell sheet offers a service and a shop as separate rows", () => {
  assert.deepEqual(
    MARKET_SELL_OPTIONS.map((o) => [o.label, o.href]),
    [
      ["Offer a service", "/services/manage"],
      ["Sell from a shop", "/shops/manage"],
      ["Create an event", "/organizer/events/new"],
      ["Resell a ticket", "/resale"],
    ],
  );
  assert.match(MARKET_SELL_OPTIONS[0].hint, /DJs, photography, beauty, trades, tutoring & skills/);
  assert.match(MARKET_SELL_OPTIONS[1].hint, /Food menus, catering, fashion, merch & local goods/);
  const market = src("components/market-browse.tsx");
  assert.match(market, /MARKET_SELL_OPTIONS/);
  assert.doesNotMatch(market, /List a shop item/);
});

test("Menu drawer lists My Services and My Shop separately", () => {
  const labels = MENU_DRAWER_ITEMS.map((i) => i.label);
  assert.ok(labels.includes("My Services"));
  assert.ok(labels.includes("My Shop"));
  assert.ok(!labels.includes("My Shop / Sell on Market"));
  assert.equal(MENU_DRAWER_ITEMS.find((i) => i.label === "My Services")?.href, "/services/manage");
  assert.equal(MENU_DRAWER_ITEMS.find((i) => i.label === "My Shop")?.href, "/shops/manage");
  const viewer = menuDrawerItemsFor("buyer").map((i) => i.href);
  assert.ok(viewer.includes("/services/manage") && viewer.includes("/shops/manage"));
  assert.match(src("components/menu-drawer.tsx"), /service: Scissors/);
});

test("Create sheet, Profile, Tickets and storefront separate Services and Shops", () => {
  const create = src("components/create-sheet.tsx");
  assert.match(create, /href="\/services\/manage"/);
  assert.match(create, /Offer a service/);
  assert.match(create, /Manage my shop/);
  assert.doesNotMatch(create, /List a Shop, Menu, Catering or Service/);
  const profile = src("components/instagram-profile.tsx");
  assert.doesNotMatch(profile, /Shop Manager/);
  assert.equal((profile.match(/href="\/services\/manage"/g) || []).length, 2);
  assert.equal((profile.match(/href="\/shops\/manage"/g) || []).length, 2);
  const tickets = src("app/tickets/page.tsx");
  assert.match(tickets, /href="\/services\/manage"[^>]*>My Services</);
  assert.match(tickets, /href="\/shops\/manage"[^>]*>My Shop</);
  assert.doesNotMatch(tickets, /Open \/ Manage Shop/);
  assert.match(src("components/shop-storefront.tsx"), /href=\{managePathForProfile\(shop\)\}/);
});

test("private paths cover /services/manage but keep /services public", () => {
  assert.equal(isPrivatePath("/services/manage"), true);
  assert.equal(isPrivatePath("/shops/manage"), true);
  assert.equal(isPrivatePath("/services"), false);
  assert.equal(isPrivatePath("/shops"), false);
  assert.equal(isPrivatePath("/shops/kota-kings"), false);
});

test("quick setup shows only the essentials and tucks the rest into a collapsed section", () => {
  const m = src("components/listing-manager.tsx");
  assert.match(m, /data-testid="quick-setup"/);
  assert.match(m, /const showQuickSetup = creatingNew \|\| !activeShop/);
  assert.match(m, /Add photo, bio &amp; more details \(optional\)/);
  assert.match(m, /WhatsApp \/ phone \(optional\)/);
  assert.match(m, /Create & add my first service/);
  assert.match(m, /Open shop & add first item/);
  // Shops quick setup uses pill buttons rather than a raw select.
  assert.match(m, /role="radiogroup" aria-label="Shop type"/);
  assert.doesNotMatch(m, /<select value=\{shopType\}/);
  assert.match(m, /SHOP_TYPE_PILL_ORDER: ShopType\[\] = \["FOOD_MENU", "PRODUCTS", "CATERING"\]/);
  // After creating, land on the Listings tab with the quick-add form ready.
  assert.match(m, /setTab\("listings"\);\s*setAddOpenChoice\(true\)/);
  // "+ New" opens quick setup again.
  assert.match(m, /onClick=\{startNew\}/);
});

test("existing profiles get a compact header and three one-job tabs, Listings first", () => {
  const m = src("components/listing-manager.tsx");
  assert.match(m, /data-testid="listing-workspace"/);
  assert.match(m, /useState<WorkspaceTab>\("listings"\)/);
  assert.match(m, /label: isServices \? "My Services" : "Items"/);
  assert.match(m, /label: "Profile"/);
  assert.match(m, /label: "Promote"/);
  assert.match(m, /View live page/);
  assert.match(m, /shops\.length > 1 &&/);
  // Listings: cards, emerald add toggle, auto-open when empty.
  assert.match(m, /"\+ Add a service" : "\+ Add an item"/);
  assert.match(m, /const addOpen = addOpenChoice \?\? items\.length === 0/);
  assert.match(m, /More options \(description, duration, add-ons\)/);
  assert.match(m, /Price \(R\)/);
  // Promote tab.
  assert.match(m, /Post to the Home feed/);
  // Profile tab keeps capacity collapsed.
  assert.match(m, /Capacity &amp; urgent availability/);
  // Deep Emerald primary CTA.
  assert.match(m, /bg-\[#059669\]/);
  assert.match(m, /hover:bg-\[#10B981\]/);
  // Old stacked numbered sections are gone.
  assert.doesNotMatch(m, /1\. Shop Profile|2\. Menu Items|3\. Publish a Post/);
});
