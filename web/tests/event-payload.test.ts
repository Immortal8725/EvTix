import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { campusPayload, launchKitPayload, omitBlankOptional } from "../src/lib/event-payload";

test("Everyone events omit campus from the payload", () => {
  const payload = { title: "Crazy day", audience: "everyone", ...campusPayload("everyone", "TUT") };
  assert.equal(Object.hasOwn(payload, "campus"), false);
  assert.equal(JSON.stringify(payload).includes("campus"), false);
});

test("students-only events send their campus", () => {
  assert.deepEqual(campusPayload("campus", " TUT "), { campus: "TUT" });
});

test("blank optional fields are omitted and filled ones are kept", () => {
  const payload = { title: "Crazy day", bannerImageUrl: "", activity: " ", ageRestriction: "none", selfCheckin: false };
  assert.deepEqual(omitBlankOptional(payload, ["bannerImageUrl", "activity", "ageRestriction"]), {
    title: "Crazy day",
    ageRestriction: "none",
    selfCheckin: false,
  });
});

test("launch kit sends campus only for campus kits", () => {
  const a = { title: "Chat", startDateTime: "2027-02-01T18:00:00+02:00", campus: "" };
  assert.equal(Object.hasOwn(launchKitPayload("church-conference", a), "campus"), false);
  assert.equal(Object.hasOwn(launchKitPayload("church-conference", { ...a, campus: "TUT" }), "campus"), false);
  assert.equal(launchKitPayload("campus-party", { ...a, campus: "TUT" }).campus, "TUT");
});

test("create event page uses the campus payload helper", () => {
  const src = readFileSync(join(process.cwd(), "src/app/organizer/events/new/page.tsx"), "utf8");
  assert.match(src, /\.\.\.campusPayload\(audience, campus\)/);
  assert.doesNotMatch(src, /campus:\s*audience === "campus" \? campus : ""/);
});
