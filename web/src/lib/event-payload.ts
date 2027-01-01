/** Only students-only events send a campus. Everyone events omit the key entirely. */
export function campusPayload(audience: string, campus: string): { campus?: string } {
  return audience === "campus" ? { campus: campus.trim() } : {};
}

/** Removes blank values from optional fields so older API versions don't reject them as missing. */
export function omitBlankOptional<T extends Record<string, unknown>>(payload: T, keys: readonly string[]): Partial<T> {
  const out: Record<string, unknown> = { ...payload };
  for (const key of keys) {
    const v = out[key];
    if (v === null || v === undefined || (typeof v === "string" && v.trim() === "")) delete out[key];
  }
  return out as Partial<T>;
}

/** Launch kit: only campus kits send a campus. */
export function launchKitPayload<T extends { campus?: string; startDateTime: string }>(kit: string, answers: T): Partial<T> {
  const { campus, ...rest } = answers;
  const payload: Record<string, unknown> = { ...rest, startDateTime: new Date(answers.startDateTime).toISOString() };
  if (kit.startsWith("campus") && campus?.trim()) payload.campus = campus.trim();
  return payload as Partial<T>;
}
