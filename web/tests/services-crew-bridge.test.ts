import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { MENU_DRAWER_ITEMS, menuDrawerItemsFor } from "../src/lib/market-grid";

const src = (p: string) => readFileSync(join(__dirname, "..", "..", "src", p), "utf8");
const routeExists = (p: string) => existsSync(join(__dirname, "..", "..", "src", "app", p, "page.tsx"));

test("Event Crew, Services and organiser crew routes all still exist", () => {
  for (const route of ["jobs", "organizer/crew", "organizer/crew/find", "services", "services/manage"]) {
    assert.ok(routeExists(route), "/" + route);
  }
});

test("/jobs is framed clearly as Event Crew (Gigs) for paid event shifts", () => {
  const jobs = src("app/jobs/page.tsx");
  assert.match(jobs, /<h1[^>]*>Event Crew \(Gigs\)<\/h1>/);
  assert.match(jobs, /Work paid shifts at Azantix events/);
  assert.doesNotMatch(jobs, /<h1[^>]*>Gigs<\/h1>/);
});

test("/jobs cross-links to My Services at the top and the footer", () => {
  const jobs = src("app/jobs/page.tsx");
  assert.match(jobs, /Want to advertise your own services to everyday customers\?/);
  assert.match(jobs, /href="\/services\/manage"[^>]*>Set up My Services →<\/Link>/);
  assert.equal((jobs.match(/<ServicesBridge\b/g) || []).length, 2, "bridge shown near the header and in the footer");
  assert.match(jobs, /<footer[\s\S]*<ServicesBridge \/>[\s\S]*<\/footer>/);
});

test("Menu drawer and navigation label Crew as Event Crew (Gigs), distinct from My Services", () => {
  const crew = MENU_DRAWER_ITEMS.find((i) => i.href === "/jobs");
  assert.ok(crew);
  assert.equal(crew!.label, "Event Crew (Gigs)");
  assert.equal(MENU_DRAWER_ITEMS.find((i) => i.href === "/services/manage")?.label, "My Services");
  assert.equal(MENU_DRAWER_ITEMS.some((i) => i.label === "Crew & Jobs"), false);
  for (const role of ["buyer", "organizer", "crew", "admin"]) {
    assert.equal(menuDrawerItemsFor(role).find((i) => i.href === "/jobs")?.label, "Event Crew (Gigs)", role);
  }
  const tabs = src("components/home-bottom-nav.tsx");
  assert.match(tabs, /\{ href: "\/jobs", label: "Event Crew", icon: Briefcase \}/);
  assert.doesNotMatch(tabs, /label: "Gigs"/);
  const shell = src("components/shell.tsx");
  assert.match(shell, /href === "\/jobs" \? "Event Crew \(Gigs\)" : label/);
  assert.match(shell, /<Link href="\/jobs" className="hover:text-gold">Event Crew \(Gigs\)<\/Link>/);
});

test("My Services shows a compact bridge to the Event Crew roster, only in services mode", () => {
  const manager = src("components/listing-manager.tsx");
  assert.match(manager, /\{isServices && \(\s*<aside\s*data-testid="services-crew-bridge"/);
  assert.match(manager, /Also open to working paid event shifts\?/);
  assert.match(manager, /href="\/jobs"[^>]*>\s*Join the Event Crew roster →\s*<\/Link>/);
  // Sits at the bottom of the workspace, after the Promote tab panel.
  const promote = manager.indexOf('id="listing-panel-promote"');
  const bridge = manager.indexOf('data-testid="services-crew-bridge"');
  assert.ok(promote > 0 && bridge > promote, "bridge is below the tab panels");
});

test("Organiser crew desk and Find crew link organisers to Services for vendor packages", () => {
  const banner = src("components/services-bridge-banner.tsx");
  assert.match(banner, /Need a full vendor package \(catering, decor, DJ, photography\)\?/);
  assert.match(banner, /href="\/services"[^>]*>\s*Browse Services →\s*<\/Link>/);
  for (const page of ["app/organizer/crew/page.tsx", "app/organizer/crew/find/page.tsx"]) {
    const text = src(page);
    assert.match(text, /import \{ ServicesBridgeBanner \} from "@\/components\/services-bridge-banner";/, page);
    assert.match(text, /<ServicesBridgeBanner\b/, page);
    assert.match(text, />Event Crew \(Gigs\)<\/p>/, page);
  }
});

test("Bridge strips use theme tokens so dark and light mode both stay readable", () => {
  for (const file of ["components/services-bridge-banner.tsx", "components/listing-manager.tsx"]) {
    const text = src(file);
    const start = text.indexOf(file.includes("banner") ? "<aside" : 'data-testid="services-crew-bridge"');
    const block = text.slice(start, start + 900);
    assert.match(block, /border-line/);
    assert.match(block, /bg-\[var\(--surface\)\]/);
    assert.match(block, /text-\[var\(--gold-text\)\]/);
    assert.doesNotMatch(block, /#[0-9a-fA-F]{6}/, "no hard-coded colours");
  }
});
