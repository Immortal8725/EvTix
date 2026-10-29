import { test } from "node:test";
import assert from "node:assert/strict";
import { attributesBody, bestPath, cleanShape, priceOf, seatLift, seatState, sectionTransform } from "../src/lib/seat-extras";
import { fromApi, toPayload, newSection } from "../src/lib/seat-plan";

test("shape is clamped and only curved rows bend", () => {
  assert.deepEqual(cleanShape({ shape: "curved", curve: 300, angle: -90, mirror: true }), { shape: "curved", curve: 100, angle: -45, mirror: true });
  assert.deepEqual(cleanShape({ shape: "circle", curve: 50 }), { shape: "rows", curve: 0, angle: 0, mirror: false });
});

test("curved rows: middle seat stays, ends drop evenly", () => {
  assert.equal(seatLift(60, 4, 9), 0);
  assert.equal(seatLift(60, 0, 9), seatLift(60, 8, 9));
  assert.ok(seatLift(60, 0, 9) > seatLift(60, 2, 9));
  assert.equal(seatLift(0, 0, 9), 0);
});

test("section transform for angle and mirror", () => {
  assert.equal(sectionTransform({ angle: 20, mirror: true }), "rotate(20deg) scaleX(-1)");
  assert.equal(sectionTransform({}), undefined);
});

test("painted price wins, seat states and seat tools body", () => {
  assert.equal(priceOf({ id: "a", price: 400 }, 250), 400);
  assert.equal(priceOf({ id: "a" }, 250), 250);
  assert.equal(seatState("unavailable"), "unavailable");
  assert.equal(seatState("held"), "taken");
  assert.equal(attributesBody([], "block", "").problem, "Tap the seats to change first");
  assert.equal(attributesBody(["a"], "price", "-5").problem, "Give a price of R0 or more");
  assert.deepEqual(attributesBody(["a"], "price", "350").body, { seatIds: ["a"], action: "price", price: 350 });
  assert.deepEqual(attributesBody(["a"], "hold", "", "Sponsor").body, { seatIds: ["a"], action: "hold", note: "Sponsor" });
  assert.equal(bestPath("e1", 3, "s1", true), "/api/v1/events/e1/seats/best?count=3&section=s1&wheelchair=true");
});

test("planner keeps the hall shape through save and load", () => {
  const s = { ...newSection(0), shape: "curved" as const, curve: 70, angle: 15, mirror: true };
  const layout = toPayload([s], null).sections[0].layout;
  assert.equal(layout.shape, "curved");
  assert.equal(layout.curve, 70);
  const back = fromApi([{ id: "x", name: "Stalls", price: 250, rows: [{ label: "A", seats: 3 }], layout }])[0];
  assert.equal(back.shape, "curved");
  assert.equal(back.angle, 15);
  assert.equal(back.mirror, true);
});
