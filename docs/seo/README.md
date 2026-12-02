# Azantix SEO pass

What was checked, what changed, and what only the owner can do. Samples in this folder come from a local production build
(`next start`) pointed at the live API, on 2 December 2026.

## What was wrong before

| Area | Before |
| --- | --- |
| Event times | Event pages rendered time in the server's zone (UTC), so a 04:00 start read "02:00" in the page and the description, while the JSON-LD said 04:00+02:00. |
| Event titles and descriptions | `{Event} tickets – {Venue}, {City}`, no date. Description was only "date · venue · price", no words from the organiser. |
| Private pages | Hidden only by a robots.txt block. Pages the menu links to (login, my tickets, organiser tools) could still appear as bare URLs, and client-only pages had no noindex at all. |
| Public pages with no metadata | `/privacy`, `/resale`, `/campus`, `/campus/societies`, `/campus/nearby` and `/campus/hub/*` fell back to the home title and description. `/o/*` and `/v/*` duplicated `/organiser/*` and `/venue/*`. |
| Not-found | Default Next 404 with no links. |
| Share image | None for the home page or any page without a poster. |
| Structured data | No BreadcrumbList, no ItemList on city pages, WebSite had no SearchAction (and the home page had no `?q=`), Organization logo was a 16 px favicon, blog posts were typed `Article`. |
| Sitemap | `lastmod` was "now" on every URL (made up), `/refunds` (a personal page) was listed, `/explore`, `/help` and the map were not, and the blog index was listed while empty. |
| Speed | Every event card image loaded eagerly (about 290 on the home page). The event page hero was a plain unoptimised `<img>`. |
| Past, test and junk events | Test entries such as "one" at a venue called "gen" were indexable. |

## What changed

- **Event pages**: title `{Event} tickets – {date}, {City} | Azantix`; description built from date, venue, price line and the organiser's own words (max 160 characters); South African time everywhere (`when()` now fixes `Africa/Johannesburg`); visible breadcrumb plus BreadcrumbList; hreflang `en-ZA` and `x-default`; test entries are noindex; finished events carry no offers.
- **Event JSON-LD**: `@id`, `inLanguage`, `isAccessibleForFree` for free events, `geo` only for a real pin (never a city-centre guess), organiser URL points at `/organiser/*`, non-http(s) banners fall back to the generated share card, and no Event data at all when there is no usable start date. External listings keep one offer: the real seller's https URL, and no Azantix organiser.
- **Indexing rules** (`lib/private-paths.ts`): robots.txt blocks `/api /admin /account /checkout /orders /pay /split /claim /embed /blog/write`. Menu-linked private pages (`/tickets /organizer /login /scanner /door /refunds ...`) stay crawlable and send `X-Robots-Tag: noindex, nofollow`, so Google can actually read the noindex.
- **Metadata helper** (`lib/page-meta.ts`): canonical, hreflang, robots, Open Graph and Twitter in one place; applied to home, city and weekend pages, explore, privacy, terms, help, resale and the campus pages. Empty city pages stay noindex.
- **Share images**: default branded card at `/opengraph-image`; square wordmark at `/brand/logo.png` for Organization.logo. Both use the site fonts and lavender palette. They are a wordmark, not a designed logo: swap in the real logo file if you have one.
- **Structured data**: BreadcrumbList on events, blog posts and city pages; ItemList on city and weekend pages; WebSite with SearchAction (the home page now reads `?q=` into its search box); blog posts are `BlogPosting` with publisher logo, language and word count.
- **Blog**: cover and mention images get alt text; index is noindex while there are no stories and leaves the sitemap; page 2+ and tag views have their own canonical. No posts were invented.
- **Sitemap**: no fake `lastmod`; adds `/explore`, `/help`, `/campus/nearby`; drops `/refunds`; blog index joins with the first story.
- **404**: real 404 status, noindex, links to live pages.
- **Speed**: card images are `loading="lazy"` with async decoding; the event hero uses next/image with preload for supabase-hosted posters. Card images deliberately do not use the image optimiser, to keep Vercel image-optimisation usage down.
- **Tooling**: `npm run seo:check -- <url> [slug...]` checks a running site (meta, JSON-LD shape, robots, sitemap, noindex headers, 404).

## Canonical host

The canonical origin stays `https://www.azantix.co.za` (override with `NEXT_PUBLIC_SITE_URL`). The live apex `azantix.co.za` answers with a redirect to `www`, so pointing canonicals at the apex would contradict the redirect.

## Domain and DNS (owner only, nothing was changed)

From public resolvers on 2 December 2026: the apex had an A record to `169.239.180.4`, which is also `ns1.host-ww.net` (the DNS host's own server), and `www` showed both `cname.vercel-dns.com` and a CNAME to the apex, depending on the resolver. Connecting to `www` alternated between a Let's Encrypt certificate for `www.azantix.co.za` and one for `CN=ns1.host-ww.net`. Google can land on the wrong server and see a certificate error. At the DNS host: remove the stray apex A record that points at the host's own server, keep only Vercel's apex record, and set `www` to a single CNAME to `cname.vercel-dns.com`. Also make the apex-to-www redirect permanent (308) in Vercel; it is currently a 307.

## Only the owner can do

1. Verify `azantix.co.za` (Domain property) in Google Search Console and submit `https://www.azantix.co.za/sitemap.xml`; use URL Inspection on the home page and one event page.
2. Fix the DNS items above, then re-test.
3. Google Business Profile, social profiles and a real logo file.
4. Backlinks and real content: stories, organiser pages and city guides. The blog is empty, so there is nothing to rank yet.
5. Data quality: 9 imported Pretoria listings have no real start time, and the 12 older Azantix events include test entries. Google reads those dates as given.
