import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const src = (p: string) => readFileSync(join(__dirname, "..", "..", p), "utf8");

function block(css: string, start: string, from = 0): string {
  const i = css.indexOf(start, from);
  assert.ok(i >= 0, start);
  return css.slice(i, css.indexOf("}", i));
}

test("Dark mode uses the Obsidian, Charcoal, Cream, Rich Gold and Deep Emerald Azantix identity", () => {
  const css = src("src/app/globals.css");
  const dark = block(css, ':root,\n:root[data-theme="dark"]');
  for (const token of [
    "--bg: #121212",
    "--card-bg: #1e1e1e",
    "--surface: #262626",
    "--fg: #f5f2eb",
    "--muted: #a3a098",
    "--gold: #c5a880",
    "--gold-text: #c5a880",
    "--action: #059669",
    "--action-hover: #10b981",
  ]) {
    assert.ok(dark.includes(token), token);
  }
  // Old warm near-black palette is gone from dark mode.
  for (const old of ["#0c0b09", "#171410", "#d4a23a", "#f4efe6"]) assert.ok(!dark.includes(old), old);
});

test("Light mode keeps its warm off-white palette and gold buttons", () => {
  const css = src("src/app/globals.css");
  const light = block(css, ':root[data-theme="light"]');
  for (const token of ["--bg: #faf8f4", "--card-bg: #ffffff", "--gold: #d4a23a", "--action: #d4a23a", "--action-fg: #1a1408"]) {
    assert.ok(light.includes(token), token);
  }
  assert.ok(!light.includes("#059669"));
});

test("Emerald is reserved for engagement actions and unread badges", () => {
  assert.match(src("src/components/events/EventActions.tsx"), /Get tickets/);
  assert.match(src("src/components/events/EventActions.tsx"), /bg-action text-base font-semibold text-action-fg/);
  assert.match(src("src/components/home-event-feed.tsx"), /going\.on \? "bg-action text-action-fg"/);
  assert.match(src("src/app/account/notifications/page.tsx"), /bg-action[^"]*text-action-fg[\s\S]{0,400}Confirm|>\s*Confirm/);
  assert.match(src("src/components/shell.tsx"), /bg-action px-1 text-\[10px\] font-bold leading-none text-action-fg/);
  assert.match(src("src/app/messages/page.tsx"), /aria-label=\{t\.unreadCount \+ " unread"\}\s*className="size-2\.5 shrink-0 rounded-full bg-action"/);
  // Brand surfaces stay Rich Gold: the centre Create button and the profile Dashboard button.
  assert.match(src("src/components/home-bottom-nav.tsx"), /bg-gold text-ink/);
  assert.match(src("src/components/instagram-profile.tsx"), /bg-gold px-3 text-sm font-semibold text-ink[\s\S]{0,200}Dashboard/);
});

test("Menu drawer shows an icon-only Sun/Moon toggle beside the Menu title and none at the bottom", () => {
  const drawer = src("src/components/menu-drawer.tsx");
  const title = drawer.indexOf(">Menu</p>");
  const toggle = drawer.indexOf('data-testid="menu-theme-toggle"');
  const close = drawer.indexOf("data-drawer-close\n");
  assert.ok(title >= 0 && toggle > title, "toggle follows the Menu title");
  assert.ok(drawer.indexOf("Your shortcuts") > toggle, "toggle is in the header, above the content");
  const btn = drawer.slice(drawer.lastIndexOf("<button", toggle), drawer.indexOf("</button>", toggle));
  assert.match(btn, /aria-label=\{light \? "Switch to dark mode" : "Switch to light mode"\}/);
  assert.match(btn, /title=\{light \? "Switch to dark mode" : "Switch to light mode"\}/);
  assert.match(btn, /text-\[var\(--gold-text\)\]/);
  assert.match(btn, /<Moon /);
  assert.match(btn, /<Sun /);
  assert.doesNotMatch(btn, /<span/);
  assert.equal(drawer.split("flipTheme").length - 1, 2, "flipTheme is defined once and used once");
  assert.doesNotMatch(drawer, /<span className="flex-1">\{light \? "Switch to/);
  assert.ok(close === -1 || close > toggle);
  // Drawer surface is Charcoal Slate in dark mode.
  assert.match(drawer, /border-r border-line bg-card text-paper/);
});
