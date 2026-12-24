import type { Metadata } from "next";
import Link from "next/link";
import { fetchBlog } from "@/lib/server";
import { BlogCard } from "@/components/blog-card";
import { AdSlot, AdsConsent } from "@/components/ad-slot";
import { listAdPositions } from "@/lib/adsense";
import { Fragment } from "react";
import { ROBOTS_INDEX, ROBOTS_NOINDEX } from "@/lib/robots";

export const revalidate = 60;

type Search = { tag?: string; page?: string };

/** Empty index = thin page: noindex (links still followed) until the first story is published. Pages 2+ and tag views get their own canonical. */
export async function generateMetadata({ searchParams }: { searchParams: Promise<Search> }): Promise<Metadata> {
  const sp = await searchParams;
  const tag = sp.tag?.slice(0, 40) || undefined;
  const page = Math.max(0, Number.parseInt(sp.page || "0", 10) || 0);
  const data = await fetchBlog(tag, page);
  const q = new URLSearchParams({ ...(tag ? { tag } : {}), ...(page ? { page: String(page) } : {}) }).toString();
  const path = q ? `/blog?${q}` : "/blog";
  const title = tag ? `${tag} stories · Azantix blog` : page ? `Stories, page ${page + 1} · Azantix blog` : "Stories · Azantix blog";
  const description = "Event news, artist stories and going-out guides from Azantix, made in South Africa.";
  return {
    title,
    description,
    alternates: { canonical: path, types: { "application/rss+xml": "/blog/rss.xml" } },
    robots: data.posts.length ? ROBOTS_INDEX : ROBOTS_NOINDEX,
    openGraph: { title, description, url: path, type: "website", siteName: "Azantix", locale: "en_ZA" },
  };
}

export default async function BlogIndex({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const tag = sp.tag?.slice(0, 40) || undefined;
  const page = Math.max(0, Number.parseInt(sp.page || "0", 10) || 0);
  const data = await fetchBlog(tag, page);
  const qs = (p: number) => `/blog?${new URLSearchParams({ ...(tag ? { tag } : {}), page: String(p) })}`;
  return (
    <div className="mx-auto max-w-6xl">
      <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm uppercase tracking-widest text-gold">Azantix blog</p>
          <h1 className="font-display text-4xl">Stories</h1>
          <p className="mt-2 max-w-xl text-muted">News from the scene, artists to watch and guides to a good night out.</p>
        </div>
        <a href="/blog/rss.xml" className="text-sm text-muted hover:text-gold">RSS feed</a>
      </header>
      {tag ? (
        <p className="mb-6 text-sm">
          Showing posts tagged <strong className="text-gold">{tag}</strong> · <Link href="/blog" className="underline">Show all</Link>
        </p>
      ) : null}
      {data.posts.length === 0 ? (
        <p className="rounded-2xl border border-line bg-card p-8 text-center text-muted">No stories yet. Check back soon.</p>
      ) : (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {data.posts.map((p, i) => (
            <Fragment key={p.id}>
              {listAdPositions(data.posts.length).includes(i) ? <AdSlot className="sm:col-span-2 lg:col-span-3 my-0" /> : null}
              <BlogCard post={p} />
            </Fragment>
          ))}
        </div>
      )}
      <nav className="mt-10 flex justify-between text-sm" aria-label="Pages">
        {page > 0 ? <Link href={qs(page - 1)} className="hover:text-gold">← Newer</Link> : <span />}
        {data.hasMore ? <Link href={qs(page + 1)} className="hover:text-gold">Older →</Link> : <span />}
      </nav>
      {data.posts.length > 0 ? <AdSlot /> : null}
      <AdsConsent />
    </div>
  );
}
