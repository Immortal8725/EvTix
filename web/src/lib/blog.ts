/** Azantix blog helpers. Pure functions so they can be tested without a browser. */

export type BlogEventCard = { id: string; title: string; slug: string; startsAt?: string; venueName?: string; bannerUrl?: string };
export type BlogArtistCard = { id: string; name: string; slug: string; photoUrl?: string; verified?: boolean };
export type BlogPost = {
  id: string;
  title: string;
  slug: string;
  excerpt?: string | null;
  body?: string;
  coverUrl?: string | null;
  tags: string[];
  status: "draft" | "published";
  publishedAt?: string | null;
  updatedAt?: string | null;
  authorName?: string | null;
  eventId?: string | null;
  artistId?: string | null;
  event?: BlogEventCard;
  artist?: BlogArtistCard;
};
export type BlogPage = { posts: BlogPost[]; page: number; hasMore: boolean };

export const blogPath = (slug: string) => `/blog/${encodeURIComponent(slug)}`;

function escapeHtml(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

/** Only https links, site-relative links and mailto: survive; everything else (javascript:, data:, //host) is dropped. */
export function safeHref(raw: string): string | null {
  const u = raw.trim();
  if (/^https:\/\/[^\s"'<>]+$/i.test(u)) return u;
  if (/^mailto:[^\s"'<>]+$/i.test(u)) return u;
  if (/^\/(?!\/)[^\s"'<>\\]*$/.test(u)) return u;
  return null;
}

function inline(text: string) {
  // Text is escaped first, so the markdown can never inject its own tags.
  let s = escapeHtml(text);
  s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (_m, alt: string, src: string) => {
    const href = safeHref(src.replace(/&amp;/g, "&"));
    return href && href.startsWith("https://") ? `<img src="${escapeHtml(href)}" alt="${alt}" loading="lazy" />` : alt;
  });
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_m, label: string, url: string) => {
    const href = safeHref(url.replace(/&amp;/g, "&"));
    if (!href) return label;
    const ext = href.startsWith("https://");
    return `<a href="${escapeHtml(href)}"${ext ? ' rel="noopener noreferrer nofollow" target="_blank"' : ""}>${label}</a>`;
  });
  s = s.replace(/`([^`]+)`/g, "<code>$1</code>");
  s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  s = s.replace(/(^|[^*])\*([^*]+)\*/g, "$1<em>$2</em>");
  return s;
}

/** A small, safe markdown subset: headings, paragraphs, bold, italics, code, links, images, lists and quotes. */
export function renderMarkdown(md: string): string {
  const lines = (md || "").replace(/\r\n?/g, "\n").split("\n");
  const out: string[] = [];
  let para: string[] = [];
  let list: { tag: "ul" | "ol"; items: string[] } | null = null;
  const flushPara = () => {
    if (para.length) out.push(`<p>${inline(para.join(" "))}</p>`);
    para = [];
  };
  const flushList = () => {
    if (list) out.push(`<${list.tag}>${list.items.map((i) => `<li>${inline(i)}</li>`).join("")}</${list.tag}>`);
    list = null;
  };
  for (const raw of lines) {
    const line = raw.trimEnd();
    let m: RegExpMatchArray | null;
    if (!line.trim()) {
      flushPara();
      flushList();
    } else if ((m = line.match(/^(#{1,3})\s+(.*)$/))) {
      flushPara();
      flushList();
      const level = m[1].length + 1; // # becomes h2; the page title is the h1.
      out.push(`<h${level}>${inline(m[2])}</h${level}>`);
    } else if ((m = line.match(/^>\s?(.*)$/))) {
      flushPara();
      flushList();
      out.push(`<blockquote>${inline(m[1])}</blockquote>`);
    } else if ((m = line.match(/^\s*[-*]\s+(.*)$/)) || (m = line.match(/^\s*\d+[.)]\s+(.*)$/))) {
      flushPara();
      const tag = /^\s*\d/.test(line) ? "ol" : "ul";
      if (!list || list.tag !== tag) {
        flushList();
        list = { tag, items: [] };
      }
      list.items.push(m[1]);
    } else {
      flushList();
      para.push(line.trim());
    }
  }
  flushPara();
  flushList();
  return out.join("\n");
}

/** Plain-text summary for share previews when no excerpt was written. */
export function plainSummary(p: Pick<BlogPost, "excerpt" | "body">, max = 160) {
  const src = p.excerpt || (p.body || "").replace(/!\[[^\]]*\]\([^)]*\)/g, "").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/[#>*`_-]/g, " ");
  const t = src.replace(/\s+/g, " ").trim();
  return t.length > max ? t.slice(0, max - 1).trimEnd() + "…" : t;
}

export function readingMinutes(body?: string) {
  const words = (body || "").trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 200));
}

export function articleJsonLd(p: BlogPost, origin: string) {
  const url = origin + blogPath(p.slug);
  const words = (p.body || "").trim().split(/\s+/).filter(Boolean).length;
  return {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    "@id": `${url}#post`,
    headline: p.title.slice(0, 110),
    description: plainSummary(p),
    image: p.coverUrl ? [p.coverUrl] : undefined,
    datePublished: p.publishedAt || undefined,
    dateModified: p.updatedAt || p.publishedAt || undefined,
    inLanguage: "en-ZA",
    author: { "@type": p.authorName ? "Person" : "Organization", name: p.authorName || "Azantix" },
    publisher: { "@type": "Organization", "@id": `${origin}/#organization`, name: "Azantix", url: origin, logo: { "@type": "ImageObject", url: `${origin}/brand/logo.png` } },
    mainEntityOfPage: { "@type": "WebPage", "@id": url },
    url,
    wordCount: words || undefined,
    keywords: p.tags.length ? p.tags.join(", ") : undefined,
  };
}

/** JSON-LD goes inside a <script>, so "<" is escaped to stop a title closing the tag. */
export function jsonLdString(o: unknown) {
  return JSON.stringify(o).replace(/</g, "\\u003c");
}

function xml(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function rssFeed(posts: BlogPost[], origin: string) {
  const items = posts
    .map((p) => {
      const url = origin + blogPath(p.slug);
      const date = p.publishedAt ? `<pubDate>${new Date(p.publishedAt).toUTCString()}</pubDate>` : "";
      return `<item><title>${xml(p.title)}</title><link>${xml(url)}</link><guid isPermaLink="true">${xml(url)}</guid>${date}<description>${xml(plainSummary(p, 300))}</description>${p.tags.map((t) => `<category>${xml(t)}</category>`).join("")}</item>`;
    })
    .join("");
  return `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel><title>Azantix Stories</title><link>${xml(origin)}/blog</link><atom:link href="${xml(origin)}/blog/rss.xml" rel="self" type="application/rss+xml"/><description>Event news, artist stories and going-out guides from Azantix.</description><language>en-za</language>${items}</channel></rss>`;
}

export function blogSitemapUrls(rows: { slug?: string | null; updatedAt?: string | null }[], origin: string) {
  return rows
    .filter((r) => r.slug)
    .map((r) => ({ url: origin + blogPath(r.slug as string), lastModified: r.updatedAt ? new Date(r.updatedAt) : new Date() }));
}

/** "2 November 2026" in South African style and time zone. */
export function blogDate(iso?: string | null) {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString("en-ZA", { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Johannesburg" });
}
