// Google AdSense. Ads load only when a publisher ID is set, only on blog pages,
// and only after the visitor allows ad cookies (POPIA). Same choice as the organiser pixels.
export { CONSENT_KEY } from "./pixels";

const CLIENT = /^ca-pub-\d{10,20}$/;
const SLOT = /^\d{6,20}$/;

/** The publisher ID if it looks valid, otherwise null (ads stay off). */
export function adsenseClient(raw: string | undefined | null): string | null {
  const v = (raw ?? "").trim();
  return CLIENT.test(v) ? v : null;
}

export function adSlotId(raw: string | undefined | null): string | null {
  const v = (raw ?? "").trim();
  return SLOT.test(v) ? v : null;
}

/** Ads may show here: the blog list and blog posts. Never the editor. */
export function adsAllowedOn(pathname: string): boolean {
  const p = pathname.split(/[?#]/)[0].replace(/\/+$/, "") || "/";
  if (p === "/blog/write" || p.startsWith("/blog/write/") || p === "/blog/rss.xml") return false;
  return p === "/blog" || /^\/blog\/[^/]+$/.test(p);
}

/** Paths that must never carry an ad, checked again on the client as a second lock. */
export const NO_AD_PREFIXES = ["/checkout", "/pay", "/tickets", "/orders", "/account", "/organiser", "/organizer", "/admin", "/scanner", "/checkin", "/door", "/login", "/resale", "/split", "/claim"];

export function adsBlockedOn(pathname: string): boolean {
  return NO_AD_PREFIXES.some((x) => pathname === x || pathname.startsWith(`${x}/`)) || !adsAllowedOn(pathname);
}

/** Load the script only with a valid ID, an allowed page and a "yes". */
export function shouldLoadAds(client: string | null, consent: string | null, pathname: string): boolean {
  return client !== null && consent === "yes" && !adsBlockedOn(pathname);
}

export function adsenseScriptSrc(client: string): string {
  return `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(client)}`;
}

/** ads.txt line for Google. The publisher ID in ads.txt drops the "ca-" prefix. */
export function adsTxt(client: string | null): string {
  if (!client) return "# Azantix does not sell ad space yet.\n";
  return `google.com, ${client.replace(/^ca-/, "")}, DIRECT, f08c47fec0942fa0\n`;
}

/** Where ad slots go in the blog list: after every 6th card, never right after the last one. */
export function listAdPositions(count: number, every = 6): number[] {
  const out: number[] = [];
  for (let i = every; i < count; i += every) out.push(i);
  return out;
}
