/** Fan resale rules shown in the web app. The server enforces the same rules. */
export const MAX_MARKUP_PCT = 10;

export function resaleCap(face: number, markupPct = 0): number {
  const pct = Math.min(Math.max(markupPct || 0, 0), MAX_MARKUP_PCT);
  return Math.round(face * (100 + pct)) / 100;
}

export function resaleCapText(face: number, markupPct = 0): string {
  const cap = resaleCap(face, markupPct).toFixed(2);
  return markupPct > 0 ? `At most R${cap} (${markupPct}% above face)` : `Face value only: R${cap} at most`;
}

export function markupProblem(input: string): string | null {
  const n = Number(input);
  if (input.trim() === "" || Number.isNaN(n)) return "Enter a percentage";
  if (n < 0 || n > MAX_MARKUP_PCT) return "Choose between 0% and 10%";
  return null;
}

/** Minutes left on a waiting-list hold, or 0 when it is open to everyone. */
export function heldMinutesLeft(reservedUntil: string | null | undefined, now = Date.now()): number {
  if (!reservedUntil) return 0;
  return Math.max(0, Math.ceil((Date.parse(reservedUntil) - now) / 60000));
}
