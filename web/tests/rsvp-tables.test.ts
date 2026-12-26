import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildInviteUrl,
  buildPresetTables,
  buildWhatsAppShareUrl,
  DEFAULT_RESTAURANT_TABLES,
  formatSeatSummary,
  parseHandlesInput,
  tableActionLabel,
  themeChoiceLabels,
  POPIA_NOTICE,
  FREE_STYLE_HELPER,
  WAITLIST_MESSAGE,
} from "../src/lib/rsvp";
import { MENU_DRAWER_ITEMS } from "../src/lib/market-grid";
import { isPrivatePath } from "../src/lib/private-paths";

describe("RSVP, Tables & Restaurant Reservations helpers", () => {
  it("parses @handles cleanly and deduplicates them", () => {
    assert.deepEqual(
      parseHandlesInput("@Thabo, lerato; @THABO  @naledi.m\ninvalid handle!"),
      ["thabo", "lerato", "naledi.m", "invalid"],
    );
    assert.deepEqual(parseHandlesInput(""), []);
  });

  it("builds quick starter tables and restaurant defaults", () => {
    const tables = buildPresetTables(4, 8);
    assert.equal(tables.length, 4);
    assert.deepEqual(tables[0], { name: "Table 1", capacity: 8, offThemeGroup: false });
    assert.deepEqual(tables[3], { name: "Table 4", capacity: 8, offThemeGroup: false });
    assert.ok(DEFAULT_RESTAURANT_TABLES.length >= 3);
  });

  it("formats seat summaries and shareable invite / WhatsApp links", () => {
    assert.equal(formatSeatSummary(4, 8), "4 / 8 seats");
    const url = buildInviteUrl("/rsvp/all-white-30th?code=ABC123", "https://www.azantix.co.za");
    assert.equal(url, "https://www.azantix.co.za/rsvp/all-white-30th?code=ABC123");

    const wa = buildWhatsAppShareUrl("Lerato's 30th", url, "All White");
    assert.ok(wa.includes("https://wa.me/?text="));
    assert.ok(decodeURIComponent(wa).includes("Lerato's 30th"));
    assert.ok(decodeURIComponent(wa).includes("All White"));
    assert.ok(decodeURIComponent(wa).includes(url));
  });

  it("exposes Parties & Table RSVPs in the Menu drawer and keeps shared /rsvp/[slug] links accessible", () => {
    assert.equal(
      MENU_DRAWER_ITEMS.some((i) => i.href === "/rsvp" && i.label === "Parties & Table RSVPs"),
      true,
    );
    assert.equal(isPrivatePath("/rsvp/new"), true);
    assert.equal(isPrivatePath("/rsvp/leratos-30th-abc123"), false);
  });
  it("uses friendly Free Style wording, seating-mode button copy, waitlist and POPIA lines", () => {
    assert.deepEqual(themeChoiceLabels(), { yes: "Dressing to theme", no: "Doing my own thing" });
    assert.equal(tableActionLabel("PICK_YOUR_OWN"), "Claim a seat");
    assert.equal(tableActionLabel("HOST_ASSIGNED"), "Request this table");
    assert.equal(tableActionLabel("HOST_ASSIGNED", 2), "Request to sit with friends");
    assert.equal(tableActionLabel(undefined), "Claim a seat");
    assert.equal(WAITLIST_MESSAGE, "Event is full — you're on the waitlist!");
    assert.ok(POPIA_NOTICE.includes("POPIA"));
    assert.ok(FREE_STYLE_HELPER.includes("Free Style"));
  });
});
