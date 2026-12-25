import type { Metadata } from "next";
import { AdSlot, AdsConsent } from "@/components/ad-slot";
import Link from "next/link";
import { notFound } from "next/navigation";
import { fetchBlogPost } from "@/lib/server";
import { articleJsonLd, blogDate, blogPath, jsonLdString, plainSummary, readingMinutes, renderMarkdown } from "@/lib/blog";
import { breadcrumbJsonLd, canonicalOrigin } from "@/lib/seo";
import { ROBOTS_INDEX } from "@/lib/robots";

export const revalidate = 60;

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const p = await fetchBlogPost(slug);
  if (!p) return { title: "Story not found · Azantix", robots: { index: false, follow: false } };
  const description = plainSummary(p);
  const url = blogPath(p.slug);
  const images = p.coverUrl ? [{ url: p.coverUrl, width: 1200, height: 630, alt: p.title }] : undefined;
  return {
    title: `${p.title} · Azantix Stories`,
    description,
    alternates: { canonical: url, languages: { "en-ZA": url, "x-default": url } },
    robots: ROBOTS_INDEX,
    // WhatsApp, Facebook and X all read these Open Graph tags for the link preview.
    openGraph: {
      title: p.title,
      description,
      url,
      type: "article",
      siteName: "Azantix",
      locale: "en_ZA",
      publishedTime: p.publishedAt || undefined,
      modifiedTime: p.updatedAt || undefined,
      tags: p.tags,
      images,
    },
    twitter: { card: images ? "summary_large_image" : "summary", title: p.title, description },
  };
}

export default async function BlogPostPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const p = await fetchBlogPost(slug);
  if (!p) notFound();
  const origin = canonicalOrigin();
  const share = `https://wa.me/?text=${encodeURIComponent(`${p.title} ${origin}${blogPath(p.slug)}`)}`;
  return (
    <div className="mx-auto max-w-3xl">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(articleJsonLd(p, origin)) }} />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdString(breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: "Stories", path: "/blog" }, { name: p.title, path: blogPath(p.slug) }], origin)) }}
      />
      <Link href="/blog" className="text-sm text-muted hover:text-gold">← All stories</Link>
      <header className="mt-4">
        {p.tags.length ? (
          <p className="flex flex-wrap gap-2 text-xs uppercase tracking-wide">
            {p.tags.map((t) => (
              <Link key={t} href={`/blog?tag=${encodeURIComponent(t)}`} className="text-gold hover:underline">{t}</Link>
            ))}
          </p>
        ) : null}
        <h1 className="mt-2 font-display text-4xl leading-tight">{p.title}</h1>
        <p className="mt-3 text-sm text-muted">
          {p.authorName ? `${p.authorName} · ` : ""}{blogDate(p.publishedAt)} · {readingMinutes(p.body)} min read
        </p>
      </header>
      {p.coverUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={p.coverUrl} alt={p.title} fetchPriority="high" decoding="async" className="mt-6 w-full rounded-2xl object-cover" />
      ) : null}
      <article className="blog-body mt-8" dangerouslySetInnerHTML={{ __html: renderMarkdown(p.body || "") }} />
      <AdSlot />
      {p.event || p.artist ? (
        <section className="mt-10 grid gap-4 sm:grid-cols-2" aria-label="Mentioned in this story">
          {p.event ? (
            <Link href={`/events/${encodeURIComponent(p.event.slug)}`} className="flex gap-3 rounded-2xl border border-line bg-card p-3 hover:border-gold">
              {p.event.bannerUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={p.event.bannerUrl} alt={`Poster for ${p.event.title}`} loading="lazy" className="h-20 w-20 rounded-xl object-cover" />
              ) : null}
              <div>
                <p className="text-xs uppercase text-gold">Event</p>
                <p className="font-semibold">{p.event.title}</p>
                <p className="text-sm text-muted">{[blogDate(p.event.startsAt), p.event.venueName].filter(Boolean).join(" · ")}</p>
                <p className="mt-1 text-sm text-gold">Get tickets →</p>
              </div>
            </Link>
          ) : null}
          {p.artist ? (
            <Link href={`/artist/${encodeURIComponent(p.artist.slug)}`} className="flex gap-3 rounded-2xl border border-line bg-card p-3 hover:border-gold">
              {p.artist.photoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={p.artist.photoUrl} alt={p.artist.name} loading="lazy" className="h-20 w-20 rounded-full object-cover" />
              ) : null}
              <div>
                <p className="text-xs uppercase text-gold">Artist</p>
                <p className="font-semibold">{p.artist.name}{p.artist.verified ? " ✓" : ""}</p>
                <p className="mt-1 text-sm text-gold">Follow for new shows →</p>
              </div>
            </Link>
          ) : null}
        </section>
      ) : null}
      <footer className="mt-10 border-t border-line pt-6">
        <a href={share} target="_blank" rel="noopener noreferrer" className="inline-block rounded-full bg-action px-5 py-2 text-sm font-semibold text-action-fg">
          Share on WhatsApp
        </a>
      </footer>
      <AdsConsent />
    </div>
  );
}
