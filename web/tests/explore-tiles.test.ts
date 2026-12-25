import test from "node:test";
import assert from "node:assert/strict";
import {
  initialRotation,
  mosaicGaps,
  mosaicOverlaps,
  mosaicSlots,
  nextRotationSlot,
  rotateSlot,
} from "../src/lib/explore-tiles.js";

test("dense mosaic slot math leaves zero empty gaps", () => {
  for (const count of [1, 3, 5, 7, 10, 20]) {
    const slots = mosaicSlots(count);
    assert.equal(slots.length, count, "one slot per event for " + count);
    assert.equal(mosaicOverlaps(slots), false, "no overlap for " + count);
    assert.deepEqual(mosaicGaps(slots), [], "gaps for " + count + ": " + JSON.stringify(mosaicGaps(slots)));
  }
  for (let count = 0; count <= 40; count++) {
    const slots = mosaicSlots(count);
    assert.equal(slots.length, count);
    assert.equal(mosaicOverlaps(slots), false, "overlap at " + count);
    assert.deepEqual(mosaicGaps(slots), [], "gap at " + count + " " + JSON.stringify(mosaicGaps(slots)));
  }
});

test("the third tile no longer leaves row 1 column 3 empty", () => {
  const slots = mosaicSlots(10);
  const coversTopRight = slots.some(
    (s) => s.rowStart <= 1 && s.rowStart + s.rowSpan > 1 && s.colStart <= 3 && s.colStart + s.colSpan > 3,
  );
  assert.equal(coversTopRight, true);
  assert.equal(slots[0].big, true);
  assert.equal(slots[0].colStart, 1);
  assert.equal(slots[1].colStart, 3);
  assert.equal(slots[1].rowStart, 1);
});

test("short lists never promote a featured tile that would leave a hole", () => {
  for (const count of [1, 2]) {
    assert.equal(mosaicSlots(count).every((s) => !s.big), true);
  }
  assert.equal(mosaicSlots(3).filter((s) => s.big).length, 1);
});

test("tile rotation picks a non-duplicate replacement and never duplicates a visible tile", () => {
  const ranked = Array.from({ length: 12 }, (_, i) => "e" + i);
  let state = initialRotation(ranked, 8);
  assert.deepEqual(state.slots, ranked.slice(0, 8));
  assert.deepEqual(state.pool, ranked.slice(8));

  for (let step = 0; step < 20; step++) {
    const slot = nextRotationSlot(state.slots.length, step, new Set());
    assert.notEqual(slot, null);
    const before = new Set(state.slots);
    const next = rotateSlot(state, slot as number);
    assert.ok(next, "expected a replacement at step " + step);
    const incoming = next!.slots[slot as number];
    assert.equal(before.has(incoming), false, "replacement was already visible");
    assert.equal(new Set(next!.slots).size, next!.slots.length, "visible tiles duplicated");
    for (const id of next!.pool) assert.equal(next!.slots.includes(id), false);
    state = next!;
  }
});

test("rotation does nothing when every event is already visible", () => {
  const state = initialRotation(["a", "b", "c"], 30);
  assert.equal(state.pool.length, 0);
  assert.equal(rotateSlot(state, 0), null);
});

test("rotation skips a held tile", () => {
  assert.equal(nextRotationSlot(4, 1, new Set([1])), 2);
  assert.equal(nextRotationSlot(3, 0, new Set([0, 1, 2])), null);
});
