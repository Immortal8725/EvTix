// Pages that must never show in search results: accounts, money, tickets, tools and admin.
// Pure data (no imports) so next.config.ts, robots.ts and the tests can all read it.

/** Never crawled and never indexed. Nothing public links to these, so a robots.txt block is safe. */
export const BLOCKED_PATHS = [
  "/api", "/admin", "/account", "/checkout", "/orders", "/pay", "/split", "/claim", "/embed", "/blog/write",
];

/** Crawlable on purpose: the site menu links to them, so Google must be able to read their "noindex" header.
 * (A page blocked in robots.txt can still be listed as a bare URL when other pages link to it.) */
export const NOINDEX_ONLY_PATHS = [
  "/tickets", "/organizer", "/scanner", "/door", "/login", "/following", "/invite", "/applications", "/checkin", "/lifts",
  "/jobs/profile", "/jobs/register", "/jobs/needs", "/vendor", "/affiliate", "/ambassador", "/support",
  "/stokvels/new", "/refunds",
  // Signed-in social screens added later: direct messages, private squads and the shop manager.
  "/messages", "/squads", "/shops/manage", "/services/manage", "/rsvp/new",
];

/** Every private prefix, blocked or noindex-only. */
export const PRIVATE_PATHS = [...BLOCKED_PATHS, ...NOINDEX_ONLY_PATHS];

/** True when the path sits at or under a private prefix. */
export function isPrivatePath(path: string) {
  const p = path.split("?")[0].replace(/\/+$/, "") || "/";
  return PRIVATE_PATHS.some((base) => p === base || p.startsWith(`${base}/`)) || /^\/campus\/societies\/[^/]+(\/.*)?$/.test(p);
}

/** Next.js `headers()` sources: each prefix and everything under it. */
export function privateHeaderSources() {
  return [...PRIVATE_PATHS.flatMap((p) => [p, `${p}/:path*`]), "/campus/societies/:id", "/campus/societies/:id/:path*"];
}
