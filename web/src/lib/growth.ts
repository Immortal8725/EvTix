/** Organiser growth helpers: UTM capture, report maths, campaign checks. Kept free of React so they can be tested. */

export type Utm = { utmSource?: string; utmMedium?: string; utmCampaign?: string };
export const UTM_KEY = "azantix.utm";

const clean = (v: string | null, max: number) => {
  const s = (v || "").trim().toLowerCase().replace(/[^a-z0-9._-]/g, "").slice(0, max);
  return s || undefined;
};

/** UTM tags from a URL search string. A bare ?ref= or the referring site counts as the source when there is no utm_source. */
export function utmFrom(search: string, referrer = ""): Utm | null {
  const q = new URLSearchParams(search);
  let source = clean(q.get("utm_source") || q.get("ref"), 60);
  if (!source && referrer) {
    try {
      const host = new URL(referrer).hostname.replace(/^www\./, "");
      if (host && !/azantix|localhost/.test(host)) source = clean(host.split(".")[0] === "l" || host.startsWith("lm.") ? "facebook" : host.split(".")[0], 60);
    } catch {
      /* not a URL */
    }
  }
  if (!source) return null;
  return { utmSource: source, utmMedium: clean(q.get("utm_medium"), 60), utmCampaign: clean(q.get("utm_campaign"), 80) };
}

export type Day = { day: string; orders: number; tickets: number; revenue: number };
/** Bar heights (0–100) for sales by day, with empty days filled in so the chart reads as time. */
export function dayBars(days: Day[]) {
  if (!days.length) return [];
  const byDay = new Map(days.map((d) => [d.day, d]));
  const out: { day: string; tickets: number; revenue: number; height: number }[] = [];
  const start = new Date(`${days[0].day}T00:00:00Z`);
  const end = new Date(`${days[days.length - 1].day}T00:00:00Z`);
  for (let t = start.getTime(), n = 0; t <= end.getTime() && n < 120; t += 86_400_000, n++) {
    const key = new Date(t).toISOString().slice(0, 10);
    const d = byDay.get(key);
    out.push({ day: key, tickets: Number(d?.tickets || 0), revenue: Number(d?.revenue || 0), height: 0 });
  }
  const max = Math.max(1, ...out.map((d) => d.tickets));
  return out.map((d) => ({ ...d, height: Math.round((d.tickets / max) * 100) }));
}

export const SMS_MAX = 480;
export function campaignProblem(channel: string, subject: string, body: string) {
  if (!body.trim()) return "Write a message";
  if (channel === "sms" && body.length > SMS_MAX) return `Keep SMS to ${SMS_MAX} characters`;
  if (channel === "email" && !subject.trim()) return "Give the email a subject";
  return null;
}

/** Same price rule as the API: R499 a week, 20% off from 4 weeks. */
export const featuredPrice = (weeks: number) => Math.round(499 * weeks * (weeks >= 4 ? 0.8 : 1) * 100) / 100;
