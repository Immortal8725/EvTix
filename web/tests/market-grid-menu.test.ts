import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  ALL_SA_LABEL,
  FALLBACK_SHORTCUTS,
  MARKET_CITY_OPTIONS,
  MENU_DRAWER_ITEMS,
  buildShortcuts,
  formatRandSpaced,
  isAdminRole,
  isNearbyListing,
  marketCaption,
  menuDrawerItemsFor,
  messageSellerHref,
  parseMessageSellerQuery,
  readDraftParam,
  sellerPrefillMessage,
} from "../src/lib/market-grid";
import { MARKET_CATEGORIES, resaleToListing } from "../src/lib/market-categories";

const src = (p: string) => readFileSync(join(__dirname, "..", "..", p), "utf8");

test("Market grid captions are price-first in rand", () => {
  assert.equal(formatRandSpaced(1600), "R 1,600");
  assert.equal(formatRandSpaced(2750), "R 2,750");
  assert.equal(formatRandSpaced(65.5), "R 65.50");
  assert.deepEqual(marketCaption({ kind: "shop", title: "Sony Camera", priceZar: 1600 }), { price: "From R 1,600", title: "Sony Camera" });
  assert.deepEqual(marketCaption({ kind: "event", title: "AfroConnect GA", priceZar: 250 }), { price: "R 250", title: "AfroConnect GA" });
  assert.deepEqual(marketCaption({ kind: "event", title: "Campus Showcase", priceZar: 0 }), { price: "Free", title: "Campus Showcase" });
  assert.deepEqual(marketCaption({ kind: "resale", title: "Amapiano After Dark", priceZar: 380 }), { price: "R 380", title: "Amapiano After Dark" });
  assert.equal(marketCaption({ kind: "event", title: "TBA", priceZar: null }).price, "Tickets");
  assert.equal(marketCaption({ kind: "shop", title: "New shop", priceZar: null }).price, "View");
});

test("Nearby badge matches the selected city only", () => {
  assert.equal(isNearbyListing("Pretoria", "pretoria"), true);
  assert.equal(isNearbyListing("Cape Town", "Cape Town "), true);
  assert.equal(isNearbyListing("Johannesburg", "Pretoria"), false);
  assert.equal(isNearbyListing("", "Pretoria"), false);
  assert.equal(isNearbyListing("Pretoria", ""), false);
  assert.deepEqual([...MARKET_CITY_OPTIONS], ["Pretoria", "Johannesburg", "Cape Town", "Durban"]);
  assert.equal(ALL_SA_LABEL, "All SA");
});

test("Market keeps all 9 canonical Azantix categories and adds fan resale as Tickets", () => {
  assert.deepEqual(MARKET_CATEGORIES.map((c) => c.slug), ["tickets", "churches", "activities", "food", "catering", "beauty", "services", "fashion", "goods"]);
  const r = resaleToListing({
    id: "r1", status: "listed", askingPrice: 380, ticketType: "General Admission",
    event: { id: "e1", title: "Amapiano After Dark", city: "Johannesburg", bannerImageUrl: "https://example.test/b.jpg" },
  });
  assert.equal(r.kind, "resale");
  assert.equal(r.href, "/resale/r1");
  assert.equal(r.category, "tickets");
  assert.equal(r.priceZar, 380);
  assert.equal(r.city, "Johannesburg");
});

test("Message Seller builds /messages?to=@handle&about=Listing and pre-fills the opener", () => {
  assert.equal(messageSellerHref("zan_eli_726a21", "Kota kings"), "/messages?to=%40zan_eli_726a21&about=Kota+kings");
  assert.equal(messageSellerHref("@Zan_Eli", ""), "/messages?to=%40zan_eli");
  assert.equal(messageSellerHref(null, "Anything"), "/messages");
  assert.equal(messageSellerHref("bad handle!", "Anything"), "/messages");
  assert.deepEqual(parseMessageSellerQuery("?to=@zan_eli&about=Kota%20kings"), { handle: "zan_eli", draft: "Hi, is Kota kings still available?" });
  assert.deepEqual(parseMessageSellerQuery("to=zan_eli"), { handle: "zan_eli", draft: "Hi, is this still available?" });
  assert.equal(parseMessageSellerQuery("?about=Kota"), null);
  assert.equal(sellerPrefillMessage("  Sony   Camera "), "Hi, is Sony Camera still available?");
  assert.equal(readDraftParam("?draft=Hi%2C%20is%20Kota%20kings%20still%20available%3F"), "Hi, is Kota kings still available?");
});

test("Messages pages handle the Message Seller query and draft prefill", () => {
  const inbox = src("src/app/messages/page.tsx");
  assert.match(inbox, /parseMessageSellerQuery\(window\.location\.search\)/);
  assert.match(inbox, /\?draft=" \+ encodeURIComponent\(intent\.draft\)/);
  const thread = src("src/app/messages/[id]/page.tsx");
  assert.match(thread, /readDraftParam\(window\.location\.search\)/);
  const shop = src("src/components/shop-storefront.tsx");
  assert.match(shop, /messageSellerHref\(shop\.ownerHandle, shop\.name\)/);
});

test("Bottom-bar Market tab opens /market and stays active on resale and shops", () => {
  const nav = src("src/components/home-bottom-nav.tsx");
  assert.match(nav, /\{ href: "\/market", label: "Market", icon: Store \}/);
  assert.match(nav, /\{ href: "\/market", label: "Marketplace", icon: Store \}/);
  assert.doesNotMatch(nav, /href: "\/resale"/);
  assert.match(nav, /href === "\/market"/);
  assert.match(nav, /path === "\/resale"/);
});

test("Market page renders the 2-column square photo grid with Sell / Explore / Local", () => {
  const market = src("src/components/market-browse.tsx");
  assert.match(market, /grid-cols-2 gap-x-2\.5/);
  assert.match(market, /aspect-square/);
  assert.match(market, />\s*Sell\s*</);
  assert.match(market, />\s*Explore\s*</);
  assert.match(market, />\s*Local\s*</);
  assert.match(market, /Nearby/);
  assert.match(market, /Message Seller/);
  assert.match(market, /href="\/resale"/);
  assert.match(market, /focus-shell/);
});

test("Slide-out Menu drawer lists the core rows and hides Admin & BI from non-admins", () => {
  assert.deepEqual(MENU_DRAWER_ITEMS.map((i) => i.label), [
    "Creator Dashboard", "Messages", "Notifications", "My Tickets",
      "Parties & Table RSVPs", "My Services", "My Shop",
    "Communities & Squads", "Campus Hubs", "Stokvels & Split-Pay", "Event Crew (Gigs)",
  ]);
  assert.equal(menuDrawerItemsFor("buyer").some((i) => i.href === "/admin"), false);
  assert.equal(menuDrawerItemsFor(null).some((i) => i.href === "/admin"), false);
  assert.equal(menuDrawerItemsFor("admin").some((i) => i.href === "/admin" && i.label === "Admin & BI"), true);
  assert.equal(menuDrawerItemsFor("buyer", ["buyer", "super_admin"]).some((i) => i.href === "/admin"), true);
  assert.equal(isAdminRole("super_admin"), true);
  const drawer = src("src/components/menu-drawer.tsx");
  for (const label of ["Help & support", "Settings & privacy", "Subscriptions", "Your shortcuts", "Sign out"]) {
    assert.ok(drawer.includes(label), label);
  }
  assert.match(drawer, /aria-modal="true"/);
  assert.match(drawer, /e\.key === "Escape"/);
  assert.match(src("src/components/shell.tsx"), /<MenuDrawerButton user=\{user\} \/>/);
});

test("Drawer shortcuts use real ones first and fall back to popular quick shortcuts", () => {
  assert.deepEqual(buildShortcuts([]).map((s) => s.href), FALLBACK_SHORTCUTS.map((s) => s.href));
  const mixed = buildShortcuts([{ href: "/shops/kota-kings", label: "Kota kings" }, { href: "/tickets", label: "My Tickets" }]);
  assert.equal(mixed[0].href, "/shops/kota-kings");
  assert.equal(mixed.filter((s) => s.href === "/tickets").length, 1);
  assert.ok(mixed.length <= 6);
});
