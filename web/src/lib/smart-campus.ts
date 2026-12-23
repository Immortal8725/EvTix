/** Campus hub, society profiles and the organiser assistant. The API enforces every rule; these only drive the screens. */
export type HubEvent = {
  id: string; title: string; slug: string; category?: string; venue?: string; startDateTime: string; bannerUrl?: string;
  attendance?: boolean; society?: string; societyKind?: string; minPrice?: number | null; listingType?: string | null;
};
export type HubSociety = { id: string; name: string; slug: string; about?: string; kind?: string; logoUrl?: string; whatsappUrl?: string; instagram?: string; website?: string; members: number };
export type Hub = {
  campus: string; events?: HubEvent[]; societies: HubSociety[]; societyEvents: HubEvent[]; faithEvents: HubEvent[]; freeEvents: HubEvent[];
  attendance: { id: string; title: string; startDateTime: string; link: string }[];
};
export type SocietyProfile = { kind: string; about?: string; logoUrl?: string; whatsappUrl?: string; instagram?: string; website?: string };

export const SOCIETY_KINDS: Record<string, string> = { society: "Society", church: "Church or fellowship", organisation: "Organisation", sport: "Sport club" };

export const HUB_TABS = [
  { key: "events", label: "All campus events" },
  { key: "societyEvents", label: "Society events" },
  { key: "faithEvents", label: "Church and gospel" },
  { key: "freeEvents", label: "Free" },
] as const;

export function hubSlug(campus: string): string {
  return campus.trim().toLowerCase();
}

/** Mirrors SocietyProfile.clean so mistakes show before saving. */
export function profileProblem(p: SocietyProfile): string | null {
  if (!SOCIETY_KINDS[p.kind]) return "Pick society, church, organisation or sport.";
  for (const u of [p.logoUrl, p.website, p.whatsappUrl]) if (u && !u.startsWith("https://")) return "Links must start with https://";
  if (p.whatsappUrl && !/^https:\/\/(chat\.whatsapp\.com|wa\.me)\//.test(p.whatsappUrl)) return "Use a WhatsApp group or wa.me link.";
  if (p.instagram && !/^@?[A-Za-z0-9._]{1,30}$/.test(p.instagram)) return "That Instagram handle doesn't look right.";
  if ((p.about ?? "").length > 600) return "Keep the about section under 600 characters.";
  return null;
}

export function priceLabel(min?: number | null): string {
  return !min ? "Free" : `From R${Math.round(Number(min))}`;
}

export type Suggestion = { low: number; suggested: number; high: number; comparables: number; reason: string };
export type Forecast = { sold: number; capacity: number; perDay: number; projected: number; sellOutInDays?: number | null; outlook: string };
export type Insights = { forecast: Forecast; daysLeft: number; tips: string[] };
export type Copy = { description: string; poster: string[]; engine: string };

/** Percentages for the forecast bar: sold now, and projected extra by the day. */
export function forecastBar(f: Forecast): { soldPct: number; projectedPct: number } {
  if (!f.capacity) return { soldPct: 0, projectedPct: 0 };
  const sold = Math.min(100, Math.round((100 * f.sold) / f.capacity));
  const proj = Math.min(100, Math.round((100 * f.projected) / f.capacity));
  return { soldPct: sold, projectedPct: Math.max(0, proj - sold) };
}

export function engineLabel(engine: string): string {
  return engine === "rules" ? "Written by Azantix rules" : "Written with AI. Check it before you publish";
}
