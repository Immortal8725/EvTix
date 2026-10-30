/* eslint-disable @next/next/no-img-element -- small remote banners, same as the event cards */
import Link from "next/link";
import { when } from "@/lib/api";

export type TrendingEvent = { id: string; slug: string; title: string; city: string; venueName: string; startDateTime: string; bannerImageUrl?: string };

/** Free "Trending" row on the home page: most tickets sold recently. Featured events sit in the carousel instead. */
export function TrendingRow({ events }: { events: TrendingEvent[] }) {
  if (!events.length) return null;
  return (
    <section aria-labelledby="trending">
      <h2 id="trending" className="font-display text-2xl">Trending</h2>
      <ul className="mt-3 flex snap-x gap-3 overflow-x-auto pb-2">
        {events.map((e) => (
          <li key={e.id} className="w-56 shrink-0 snap-start">
            <Link href={`/events/${e.slug}`} className="card block overflow-hidden">
              {e.bannerImageUrl ? <img src={e.bannerImageUrl} alt="" className="h-28 w-full object-cover" loading="lazy" /> : <div className="h-28 bg-line/40" />}
              <div className="p-3">
                <p className="line-clamp-2 font-semibold">{e.title}</p>
                <p className="text-xs text-paper/75">{when(e.startDateTime)} · {e.city}</p>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
