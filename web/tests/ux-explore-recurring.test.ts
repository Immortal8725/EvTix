import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  QUICK_FILTERS,
  applyQuickFilter,
  isFreeEvent,
  matchesQuickFilter,
  parseQuickFilter,
  tonightWindow,
  weekendWindowSast,
} from "../src/lib/explore-quick";
import { isRecurring, repeatBadge, repeatUntilLabel, upcomingSessions } from "../src/lib/recurring";

const src = (p: string) => readFileSync(join(__dirname, "..", "..", p), "utf8");

// Friday 25 Dec 2026, 14:00 SAST.
const NOW = new Date("2026-12-25T12:00:00Z");

test("Explore quick strip offers All, Tonight, This weekend, Free and Under R100", () => {
  assert.deepEqual(QUICK_FILTERS.map((f) => f.label), ["All", "Tonight", "This weekend", "Free", "Under R100"]);
  assert.equal(parseQuickFilter("weekend"), "weekend");
  assert.equal(parseQuickFilter("bogus"), "all");
  assert.equal(parseQuickFilter(null), "all");
});

test("Tonight keeps only events starting today in South African time", () => {
  const w = tonightWindow(NOW);
  assert.equal(new Date(w.start).toISOString(), "2026-12-24T22:00:00.000Z");
  assert.equal(w.end - w.start, 24 * 60 * 60 * 1000);
  assert.ok(matchesQuickFilter({ startDateTime: "2026-12-25T19:00:00+02:00" }, "tonight", NOW));
  assert.ok(matchesQuickFilter({ startDateTime: "2026-12-25T00:30:00+02:00" }, "tonight", NOW));
  assert.ok(!matchesQuickFilter({ startDateTime: "2026-12-26T19:00:00+02:00" }, "tonight", NOW));
  // 23:30 UTC on the 24th is already 01:30 SAST on the 25th.
  assert.ok(matchesQuickFilter({ startDateTime: "2026-12-24T23:30:00Z" }, "tonight", NOW));
});

test("This weekend runs Friday 00:00 to Monday 00:00 SAST", () => {
  const w = weekendWindowSast(NOW);
  assert.equal(new Date(w.start).toISOString(), "2026-12-24T22:00:00.000Z");
  assert.equal(new Date(w.end).toISOString(), "2026-12-27T22:00:00.000Z");
  // Wednesday 23 Dec: the coming weekend is 25–27 Dec.
  const wed = weekendWindowSast(new Date("2026-12-23T10:00:00Z"));
  assert.equal(wed.start, w.start);
  // Sunday 27 Dec still belongs to the same weekend.
  assert.equal(weekendWindowSast(new Date("2026-12-27T10:00:00Z")).start, w.start);
  assert.ok(matchesQuickFilter({ startDateTime: "2026-12-27T15:00:00+02:00" }, "weekend", NOW));
  assert.ok(!matchesQuickFilter({ startDateTime: "2026-12-28T15:00:00+02:00" }, "weekend", NOW));
});

test("Free and Under R100 use the listed from-price", () => {
  const events = [
    { id: "free", startDateTime: "2026-12-30T18:00:00+02:00", fromPrice: 0 },
    { id: "dropin", startDateTime: "2026-12-30T18:00:00+02:00", fromPrice: null, listingType: "drop_in" },
    { id: "r80", startDateTime: "2026-12-30T18:00:00+02:00", fromPrice: "80" },
    { id: "r100", startDateTime: "2026-12-30T18:00:00+02:00", fromPrice: 100 },
    { id: "unknown", startDateTime: "2026-12-30T18:00:00+02:00", fromPrice: null },
  ];
  assert.ok(isFreeEvent(events[1]));
  assert.deepEqual(applyQuickFilter(events, "free", NOW).map((e) => e.id), ["free", "dropin"]);
  assert.deepEqual(applyQuickFilter(events, "under100", NOW).map((e) => e.id), ["free", "dropin", "r80"]);
  assert.equal(applyQuickFilter(events, "all", NOW).length, events.length);
});

test("Default Explore renders the quick strip without sending people to ?view=filters", () => {
  const grid = src("src/components/explore-grid.tsx");
  assert.match(grid, /data-testid="explore-quick-strip"/);
  assert.match(grid, /QUICK_FILTERS\.map/);
  assert.match(grid, /applyQuickFilter\(searched, quick/);
});

test("Recurring display works for any event type with a repeat rule", () => {
  assert.ok(isRecurring({ repeatRule: "weekly", listingType: "azantix" }));
  assert.ok(isRecurring({ repeatRule: "daily", listingType: "drop_in" }));
  assert.ok(!isRecurring({ repeatRule: "none" }));
  assert.ok(!isRecurring({ repeatRule: null }));
  assert.ok(!isRecurring({}));
  assert.equal(repeatBadge({ repeatRule: "weekly" }), "Repeats every week");
  assert.equal(repeatBadge({ repeatRule: "daily" }), "Repeats every day");
  assert.equal(repeatBadge({ repeatRule: "none" }), "");
  assert.equal(repeatUntilLabel({ repeatRule: "weekly", repeatUntil: "2027-02-28" }), "Until 28 Feb 2027");
  assert.equal(repeatUntilLabel({ repeatRule: "weekly" }), "No end date");
  assert.deepEqual(
    upcomingSessions([
      { id: "b", startsAt: "2027-01-10T08:00:00+02:00" },
      { id: "x", startsAt: "2027-01-03T08:00:00+02:00", status: "cancelled" },
      { id: "a", startsAt: "2027-01-03T08:00:00+02:00" },
    ]).map((s) => s.id),
    ["a", "b"],
  );
});

test("Repeat selector shows for all event types and the public page shows any recurring schedule", () => {
  const form = src("src/app/organizer/events/new/page.tsx");
  assert.match(form, /data-testid="repeat-selector"/);
  assert.doesNotMatch(form, /\{dropIn \? \(\s*<div className="grid gap-3 sm:grid-cols-2">\s*<Field label="Repeat/);
  assert.match(form, /organizer\/events\/\$\{created\.id\}\/series/);
  const page = src("src/app/events/[slug]/page.tsx");
  assert.match(page, /const repeatingActivity = isRecurring\(event\);/);
  assert.match(page, /data-testid="recurring-dates"/);
});

test("/events index page exists with city links, category filters and SEO metadata", () => {
  assert.ok(existsSync(join(__dirname, "..", "..", "src/app/events/page.tsx")));
  const page = src("src/app/events/page.tsx");
  for (const city of ["/events/pretoria", "/events/johannesburg", "/events/cape-town", "/events/durban"]) assert.ok(page.includes(city), city);
  assert.match(page, /aria-label="Events by category"/);
  assert.match(page, /pageMeta\(\{/);
  assert.match(page, /path: "\/events"/);
});

test("Market has no second search icon on mobile", () => {
  const market = src("src/components/market-browse.tsx");
  assert.match(market, /hidden size-10 items-center justify-center rounded-full bg-\[var\(--surface\)\] text-paper hover:text-gold md:inline-flex/);
});

test("Share cards, logo, embed button, tier badge and scanner use the Obsidian, Cream, Rich Gold and Deep Emerald palette", () => {
  const files = [
    "src/app/opengraph-image.tsx",
    "src/app/events/[slug]/og/route.tsx",
    "src/app/brand/logo.png/route.tsx",
    "src/lib/share.ts",
    "src/lib/seo.ts",
    "src/components/organiser-tier-badge.tsx",
    "src/app/scanner/page.tsx",
    "src/app/organizer/developers/page.tsx",
  ];
  for (const f of files) {
    const text = src(f).toLowerCase();
    for (const old of ["#0e0a12", "#e7ccff", "#e4b93b", "#f3c969", "#f3c74a", "#ff8c5a"]) assert.ok(!text.includes(old), f + " still has " + old);
  }
  assert.match(src("src/app/opengraph-image.tsx"), /#121212/);
  assert.match(src("src/app/opengraph-image.tsx"), /#C5A880/);
  assert.match(src("src/lib/seo.ts"), /background:#059669/);
  const pkg = JSON.parse(src("package.json"));
  assert.equal(pkg.dependencies.next, "16.5.2");
  assert.equal(pkg.devDependencies["eslint-config-next"], "16.5.2");
});
