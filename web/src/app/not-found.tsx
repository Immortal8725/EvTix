import type { Metadata } from "next";
import Link from "next/link";
import { LANDINGS } from "@/lib/seo";

export const metadata: Metadata = { title: "Page not found | Azantix", robots: { index: false, follow: true } };

/** A real 404 (status 404, noindex) that still sends people and crawlers on to live pages. */
export default function NotFound() {
  const cities = LANDINGS.filter((l) => l.path.startsWith("/events/"));
  return (
    <div className="mx-auto max-w-xl space-y-4 py-10">
      <p className="text-xs uppercase tracking-[0.28em] text-gold">404</p>
      <h1 className="font-display text-4xl">We can&apos;t find that page</h1>
      <p className="text-paper/75">The link may be old, or the event may have been taken down. Here is where to look next:</p>
      <ul className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
        <li><Link className="text-gold underline" href="/">All events</Link></li>
        {cities.map((l) => (
          <li key={l.path}><Link className="text-gold underline" href={l.path}>{l.name}</Link></li>
        ))}
        <li><Link className="text-gold underline" href="/explore">Explore</Link></li>
        <li><Link className="text-gold underline" href="/help">Help</Link></li>
      </ul>
    </div>
  );
}
