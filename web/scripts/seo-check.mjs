#!/usr/bin/env node
// Checks a running site for the SEO basics. Usage: node scripts/seo-check.mjs http://localhost:43123 [eventSlug ...]
// Reads only public pages. Exits 1 when a hard check fails, so it can sit in CI against a preview URL.
const base = (process.argv[2] || "http://localhost:43123").replace(/\/$/, "");
const extraSlugs = process.argv.slice(3);
let failed = 0;
const ok = (c, msg) => { console.log(`${c ? "PASS" : "FAIL"}  ${msg}`); if (!c) failed++; };
const warn = (c, msg) => console.log(`${c ? "PASS" : "WARN"}  ${msg}`);

async function get(path, init) {
  const res = await fetch(base + path, { redirect: "manual", ...init });
  return { res, text: await res.text() };
}
const tag = (html, re) => (html.match(re) || [])[1];
const metas = (html) => ({
  title: tag(html, /<title>([^<]*)<\/title>/),
  description: tag(html, /<meta name="description" content="([^"]*)"/),
  canonical: tag(html, /<link rel="canonical" href="([^"]*)"/),
  robots: tag(html, /<meta name="robots" content="([^"]*)"/),
  ogImage: tag(html, /<meta property="og:image" content="([^"]*)"/),
  hreflang: [...html.matchAll(/<link rel="alternate" hrefLang="([^"]*)"/gi)].map((m) => m[1]),
});
const ld = (html) => [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)].map((m) => JSON.parse(m[1]));

function checkEvent(d, slug) {
  const need = ["name", "startDate", "location", "image"];
  ok(need.every((k) => d[k]), `${slug}: Event has ${need.join(", ")}`);
  ok(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2}$/.test(d.startDate), `${slug}: startDate is ISO 8601 with offset (${d.startDate})`);
  ok(d.location?.address?.addressCountry, `${slug}: location has addressCountry`);
  ok(d.eventStatus?.startsWith("https://schema.org/"), `${slug}: eventStatus set`);
  for (const o of d.offers || []) {
    ok(o.url?.startsWith("https://"), `${slug}: offer url is https (${o.url})`);
    if (o.price !== undefined) ok(o.priceCurrency === "ZAR" && o.availability, `${slug}: priced offer has currency and availability`);
  }
  ok(!JSON.stringify(d).includes('":null') && !JSON.stringify(d).includes('":""'), `${slug}: no null or empty values`);
}

const home = await get("/");
const hm = metas(home.text);
ok(home.res.status === 200, "home 200");
ok(hm.title && hm.description && hm.canonical, `home has title, description, canonical (${hm.canonical})`);
ok(/index/.test(hm.robots || "") && !/noindex/.test(hm.robots || ""), "home is indexable");
ok(hm.ogImage, `home has og:image (${hm.ogImage})`);
const homeLd = ld(home.text).flat();
ok(homeLd.some((d) => d["@type"] === "Organization"), "home: Organization JSON-LD");
ok(homeLd.some((d) => d["@type"] === "WebSite" && d.potentialAction?.["@type"] === "SearchAction"), "home: WebSite + SearchAction JSON-LD");

const robots = await get("/robots.txt");
ok(/Sitemap: .*\/sitemap\.xml/.test(robots.text), "robots.txt names the sitemap");
for (const p of ["/admin", "/api", "/checkout", "/account"]) ok(robots.text.includes(`Disallow: ${p}`), `robots.txt blocks ${p}`);
ok(!robots.text.includes("Disallow: /login"), "robots.txt leaves /login crawlable so its noindex is read");

const sm = await get("/sitemap.xml");
const locs = [...sm.text.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]);
ok(locs.length > 0 && new Set(locs).size === locs.length, `sitemap has ${locs.length} unique URLs`);
ok(locs.length <= 50000, "sitemap is under the 50,000 URL limit");
ok(!locs.some((u) => /\/(admin|account|checkout|tickets|login|organizer|refunds)(\/|$)/.test(u)), "sitemap lists no private pages");
const eventLocs = locs.filter((u) => /\/events\/[^/]+$/.test(u) && !/\/events\/(pretoria|johannesburg|cape-town|durban)$/.test(u));
console.log(`INFO  sitemap: ${eventLocs.length} event pages`);

const slugs = [...new Set([...extraSlugs, ...eventLocs.slice(0, 3).map((u) => u.split("/").pop())])];
for (const slug of slugs) {
  const { res, text } = await get(`/events/${slug}`);
  ok(res.status === 200, `/events/${slug} 200`);
  const m = metas(text);
  ok(m.title && m.title.length <= 90, `${slug}: title present (${m.title?.length} chars)`);
  warn((m.description || "").length >= 60 && (m.description || "").length <= 165, `${slug}: description ${(m.description || "").length} chars`);
  ok(m.canonical?.endsWith(`/events/${slug}`), `${slug}: canonical`);
  ok(m.ogImage, `${slug}: og:image`);
  ok(m.hreflang.includes("en-ZA"), `${slug}: hreflang en-ZA`);
  const blocks = ld(text).flat();
  const ev = blocks.find((d) => d["@type"] === "Event");
  if (ev) checkEvent(ev, slug); else warn(false, `${slug}: no Event JSON-LD`);
  ok(blocks.some((d) => d["@type"] === "BreadcrumbList"), `${slug}: BreadcrumbList JSON-LD`);
  ok(/<h1[ >]/.test(text), `${slug}: has an h1`);
}

for (const p of ["/events/pretoria", "/explore", "/campus", "/privacy", "/terms", "/help", "/resale"]) {
  const { res, text } = await get(p);
  const m = metas(text);
  ok(res.status === 200 && m.title && m.description && m.canonical, `${p}: 200 with title, description, canonical`);
}

for (const p of ["/login", "/tickets", "/organizer", "/admin", "/account/delete", "/refunds"]) {
  const { res } = await get(p);
  ok(/noindex/.test(res.headers.get("x-robots-tag") || ""), `${p}: X-Robots-Tag noindex (status ${res.status})`);
}

const nf = await get("/events/this-event-does-not-exist-zzz");
ok(nf.res.status === 404, "unknown event is a real 404");
ok(/noindex/.test(metas(nf.text).robots || ""), "404 page is noindex");

const logo = await get("/brand/logo.png");
ok(logo.res.status === 200 && (logo.res.headers.get("content-type") || "").includes("image/png"), "/brand/logo.png is a PNG");
const og = await get("/opengraph-image");
ok(og.res.status === 200 && (og.res.headers.get("content-type") || "").includes("image/png"), "/opengraph-image is a PNG");

console.log(failed ? `\n${failed} check(s) failed` : "\nAll hard checks passed");
process.exit(failed ? 1 : 0);
