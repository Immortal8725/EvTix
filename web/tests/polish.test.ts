import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { blend, contrast } from "../src/lib/a11y";
import { consentWording, sortConsents } from "../src/lib/consent";
import { kitProblems } from "../src/lib/launch-kit";

const themes = [
  { paper: "#f2eafb", bgs: ["#0e0a12", "#151018", "#271d30"] },
  { paper: "#1f261d", bgs: ["#eceeeb", "#f5f5f5"] },
];

test("muted text (text-paper/70) passes WCAG AA on every page and card colour", () => {
  for (const t of themes) for (const bg of t.bgs) assert.ok(contrast(blend(t.paper, bg, 0.7), bg) >= 4.5, `${t.paper} on ${bg}`);
});

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : p.endsWith(".tsx") ? [p] : [];
  });
}

test("no faint body text below the AA opacity anywhere in the app", () => {
  const bad = files(join(__dirname, "..", "..", "src")).filter((f) => /text-paper\/(1\d|2\d|3\d|4\d|5\d|6\d)\b/.test(readFileSync(f, "utf8")));
  assert.deepEqual(bad, []);
});

test("consent wording names the organiser and the way out", () => {
  assert.match(consentWording("Soshanguve Sounds"), /Soshanguve Sounds may WhatsApp me.*STOP/);
  assert.match(consentWording(), /this organiser/);
  const s = sortConsents([
    { organizerId: "b", organizer: "Zed", status: "granted", updatedAt: "" },
    { organizerId: null, organizer: "Azantix", status: "withdrawn", updatedAt: "" },
    { organizerId: "a", organizer: "Abe", status: "granted", updatedAt: "" },
  ]);
  assert.deepEqual(s.map((c) => c.organizer), ["Azantix", "Abe", "Zed"]);
});

test("launch kit form checks", () => {
  const ok = { title: "Res bash", startDateTime: "2026-11-14T20:00", venueName: "Hall", venueAddress: "TUT", city: "Pretoria", capacity: "300", campus: "TUT" };
  assert.deepEqual(kitProblems("campus-party", ok), []);
  assert.ok(kitProblems("campus-party", { ...ok, campus: "" }).length);
  assert.ok(kitProblems("church-conference", { ...ok, capacity: "5" }).length);
});
