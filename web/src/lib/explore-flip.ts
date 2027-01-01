/**
 * Explore FLIP positions are stored in document coordinates (viewport rect plus the page scroll),
 * so scrolling between two renders never looks like the cards moved. Before this, every loop append
 * replayed the distance scrolled since the previous render as a 900 ms glide on every card.
 */
export type FlipPoint = { left: number; top: number };

export function flipPoint(rect: { left: number; top: number }, scrollX: number, scrollY: number): FlipPoint {
  return { left: rect.left + scrollX, top: rect.top + scrollY };
}

export function flipOffset(prev: FlipPoint | undefined, next: FlipPoint): { dx: number; dy: number } | null {
  if (!prev) return null;
  const dx = prev.left - next.left;
  const dy = prev.top - next.top;
  if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return null;
  return { dx, dy };
}
