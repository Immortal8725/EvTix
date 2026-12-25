/** Azantix Explore mosaic packing and fade rotation helpers. */

export type MosaicSlot = {
  /** 1-based column start. */
  colStart: number;
  /** 1-based row start. */
  rowStart: number;
  colSpan: 1 | 2;
  rowSpan: 1 | 2;
  big: boolean;
};

/**
 * Pack `count` Explore tiles into a 3-column mosaic with explicit positions so
 * a 2×2 featured tile never leaves a hole beside it.
 *
 * Repeating rhythm:
 *   1. Left featured block (3 items): 2×2 on the left, two 1×1 stacked on the right.
 *   2. Solid row of up to 3 small tiles.
 *   3. Right featured block (3 items): 2×2 on the right, two 1×1 stacked on the left.
 *   4. Solid row of up to 3 small tiles.
 *
 * A featured block is only used when at least 3 items remain, so the side column
 * is always filled. Any leftover 1 or 2 items are placed from the left of the
 * next row, which is a normal end of the list rather than a hole.
 */
export function mosaicSlots(count: number): MosaicSlot[] {
  const slots: MosaicSlot[] = new Array(count);
  let i = 0;
  let row = 1;
  let phase = 0;

  const placeSmall = (index: number, colStart: number, rowStart: number) => {
    slots[index] = { colStart, rowStart, colSpan: 1, rowSpan: 1, big: false };
  };

  while (i < count) {
    const remaining = count - i;
    const kind = phase % 4;
    if (kind === 0 || kind === 2) {
      if (remaining >= 3) {
        const left = kind === 0;
        slots[i] = {
          colStart: left ? 1 : 2,
          rowStart: row,
          colSpan: 2,
          rowSpan: 2,
          big: true,
        };
        const sideCol = left ? 3 : 1;
        placeSmall(i + 1, sideCol, row);
        placeSmall(i + 2, sideCol, row + 1);
        i += 3;
        row += 2;
      } else {
        for (let k = 0; k < remaining; k++) placeSmall(i + k, k + 1, row);
        i = count;
      }
    } else {
      const n = Math.min(3, remaining);
      for (let k = 0; k < n; k++) placeSmall(i + k, k + 1, row);
      i += n;
      row += 1;
    }
    phase += 1;
  }
  return slots;
}

export type GridGap = { row: number; col: number };

/** Empty cells that are holes: anything empty before the trailing end of the last row. */
export function mosaicGaps(slots: MosaicSlot[], columns = 3): GridGap[] {
  if (slots.length === 0) return [];
  const occupied = new Set<string>();
  let maxRow = 1;
  for (const s of slots) {
    for (let r = s.rowStart; r < s.rowStart + s.rowSpan; r++) {
      for (let c = s.colStart; c < s.colStart + s.colSpan; c++) {
        occupied.add(r + ":" + c);
        if (r > maxRow) maxRow = r;
      }
    }
  }
  const gaps: GridGap[] = [];
  for (let r = 1; r <= maxRow; r++) {
    for (let c = 1; c <= columns; c++) {
      if (occupied.has(r + ":" + c)) continue;
      // Trailing empties are only allowed on the last row, and only after the last filled cell.
      if (r === maxRow) {
        // Trailing empties sit at the end of the last row, with nothing filled to their right.
        let filledToTheRight = false;
        for (let cc = c + 1; cc <= columns; cc++) {
          if (occupied.has(r + ":" + cc)) filledToTheRight = true;
        }
        if (!filledToTheRight) continue;
      }
      gaps.push({ row: r, col: c });
    }
  }
  return gaps;
}

export function mosaicOverlaps(slots: MosaicSlot[]): boolean {
  const occupied = new Set<string>();
  for (const s of slots) {
    for (let r = s.rowStart; r < s.rowStart + s.rowSpan; r++) {
      for (let c = s.colStart; c < s.colStart + s.colSpan; c++) {
        const key = r + ":" + c;
        if (occupied.has(key)) return true;
        occupied.add(key);
      }
    }
  }
  return false;
}

export type RotationState = {
  /** Event ids currently shown in each slot, in slot order. */
  slots: string[];
  /** Event ids waiting off-screen, in rotation order. */
  pool: string[];
};

/**
 * Replace the event in `slotIndex` with the next pool event that is not already visible.
 * The displaced event goes to the end of the pool. Returns null when there is no
 * off-screen event that can come in without duplicating a visible tile.
 */
export function rotateSlot(state: RotationState, slotIndex: number): RotationState | null {
  if (slotIndex < 0 || slotIndex >= state.slots.length) return null;
  const visible = new Set(state.slots);
  const pick = state.pool.findIndex((id) => !visible.has(id));
  if (pick < 0) return null;
  const incoming = state.pool[pick];
  const outgoing = state.slots[slotIndex];
  const slots = state.slots.slice();
  slots[slotIndex] = incoming;
  const pool = state.pool.filter((_, i) => i !== pick);
  if (!visible.has(outgoing) || outgoing !== incoming) pool.push(outgoing);
  // Drop any accidental duplicate of a now-visible id.
  const nowVisible = new Set(slots);
  return { slots, pool: pool.filter((id) => !nowVisible.has(id)) };
}

/** Next slot to fade, walking round-robin and skipping slots the visitor is holding. */
export function nextRotationSlot(slotCount: number, cursor: number, held: ReadonlySet<number>): number | null {
  if (slotCount <= 0) return null;
  for (let n = 0; n < slotCount; n++) {
    const slot = (cursor + n) % slotCount;
    if (!held.has(slot)) return slot;
  }
  return null;
}

/** Build the initial slot window and the off-screen pool from a ranked id list. */
export function initialRotation(rankedIds: string[], shown: number): RotationState {
  const end = Math.max(0, Math.min(shown, rankedIds.length));
  return { slots: rankedIds.slice(0, end), pool: rankedIds.slice(end) };
}
