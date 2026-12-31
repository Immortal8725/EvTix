export const MIN_LOOP_ITEMS = 6;

export function canLoop(length: number, enabled: boolean): boolean {
  return enabled && length >= MIN_LOOP_ITEMS;
}

export function loopKey(id: string | number, cycle: number): string {
  return String(id) + "-" + cycle;
}

export type InfiniteItem<T> = { item: T; key: string; cycle: number; index: number };

/** Build a view from already-loaded items. Never creates new content. */
export function infiniteItems<T>(
  items: readonly T[],
  count: number,
  loop: boolean,
  id: (item: T, index: number) => string | number,
): InfiniteItem<T>[] {
  const looping = canLoop(items.length, loop);
  const total = looping ? Math.max(0, count) : Math.max(0, Math.min(count, items.length));
  const result: InfiniteItem<T>[] = [];
  const seen = new Map<string, number>();
  const ids = items.map((item, index) => {
    const original = String(id(item, index));
    const n = seen.get(original) ?? 0;
    seen.set(original, n + 1);
    return n === 0 ? original : original + "~" + n;
  });
  for (let i = 0; i < total; i++) {
    const index = i % items.length;
    const cycle = Math.floor(i / items.length);
    result.push({ item: items[index], key: loopKey(ids[index], cycle), cycle, index });
  }
  return result;
}

export function nextInfiniteCount(current: number, length: number, page: number, loop: boolean): number {
  if (length === 0) return current;
  if (current < length) return Math.min(length, current + page);
  return canLoop(length, loop) ? current + page : current;
}

export function hasInfiniteMore(current: number, length: number, loop: boolean): boolean {
  return current < length || canLoop(length, loop);
}
