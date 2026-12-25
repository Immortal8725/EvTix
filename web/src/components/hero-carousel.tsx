"use client";

import Image from "next/image";
import Link from "next/link";
import { EventLikeButton } from "@/components/event-like-button";
import { useCallback, useEffect, useRef, useState } from "react";
import { HERO_INTERVAL_MS, canOptimise, heroDate, swipeDirection, wrap } from "@/lib/hero";

export type HeroSlide = {
  id: string;
  slug: string;
  title: string;
  bannerImageUrl: string;
  startDateTime: string;
  venueName: string;
  city: string;
  featured?: boolean;
  listingType?: string | null;
};

/**
 * Home-page poster carousel. No carousel library: a CSS transform track, ~6s auto-advance that pauses on
 * hover, focus and touch, swipe on phones, arrows + dots, and no auto-advance for prefers-reduced-motion.
 */
export function HeroCarousel({ slides }: { slides: HeroSlide[] }) {
  const count = slides.length;
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [reduced, setReduced] = useState(false);
  const touch = useRef<{ x: number; y: number } | null>(null);

  const go = useCallback((i: number) => setIndex(wrap(i, count)), [count]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const set = () => setReduced(mq.matches);
    set();
    mq.addEventListener("change", set);
    return () => mq.removeEventListener("change", set);
  }, []);

  useEffect(() => {
    if (count < 2 || paused || reduced) return;
    const t = window.setTimeout(() => setIndex((i) => wrap(i + 1, count)), HERO_INTERVAL_MS);
    return () => window.clearTimeout(t);
  }, [index, count, paused, reduced]);

  if (!count) return null;

  return (
    <section
      aria-roledescription="carousel"
      aria-label="Featured events"
      className="relative"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setPaused(false);
      }}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft") { e.preventDefault(); go(index - 1); }
        if (e.key === "ArrowRight") { e.preventDefault(); go(index + 1); }
      }}
    >
      <div
        className="relative overflow-hidden rounded-2xl border border-line bg-ink"
        onTouchStart={(e) => {
          setPaused(true);
          touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
        }}
        onTouchEnd={(e) => {
          const start = touch.current;
          touch.current = null;
          if (!start) return;
          const t = e.changedTouches[0];
          const dir = swipeDirection(t.clientX - start.x, t.clientY - start.y);
          if (dir) go(index - dir);
        }}
      >
        <div
          className={`flex ${reduced ? "" : "transition-transform duration-500 ease-out"}`}
          style={{ transform: `translateX(-${index * 100}%)` }}
          aria-live={paused || reduced ? "polite" : "off"}
        >
          {slides.map((s, i) => {
            const where = [s.venueName, s.city].filter(Boolean).join(", ");
            return (
              <div
                key={s.id}
                role="group"
                aria-roledescription="slide"
                aria-label={`${i + 1} of ${count}: ${s.title}`}
                aria-hidden={i !== index}
                className="relative w-full shrink-0"
              >
                <Link
                  href={`/events/${s.slug}`}
                  tabIndex={i === index ? 0 : -1}
                  className="group relative block aspect-[4/3] w-full focus:outline-none focus-visible:ring-2 focus-visible:ring-gold sm:aspect-[21/8]"
                >
                  <Image
                    src={s.bannerImageUrl}
                    alt={`Poster for ${s.title}`}
                    fill
                    sizes="(min-width: 1280px) 1200px, 100vw"
                    className="object-cover transition-transform duration-700 group-hover:scale-[1.02] motion-reduce:transition-none"
                    unoptimized={!canOptimise(s.bannerImageUrl)}
                    preload={i === 0}
                    fetchPriority={i === 0 ? "high" : "low"}
                    loading={i === 0 ? "eager" : "lazy"}
                  />
                  <span aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent" />
                  {s.featured && (
                    <span className="absolute left-3 top-3 rounded-full bg-black/55 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-white backdrop-blur-sm">
                      Featured
                    </span>
                  )}
                  <span className="absolute inset-x-0 bottom-0 flex flex-col gap-2 p-4 pb-5 text-white sm:flex-row sm:items-end sm:justify-between sm:p-7 sm:pb-10">
                    <span className="min-w-0">
                      <span className="block font-display text-xl leading-tight drop-shadow sm:text-2xl md:text-4xl">{s.title}</span>
                      <span className="mt-1 block text-xs text-white/85 sm:text-sm md:text-base">
                        {heroDate(s.startDateTime)}
                        {where ? ` · ${where}` : ""}
                      </span>
                    </span>
                    <span className="inline-flex w-fit shrink-0 items-center rounded-full bg-action px-3.5 py-1.5 text-sm font-semibold text-action-fg group-hover:bg-action-hover">
                      {s.listingType === "external" ? "See details" : "Get tickets"}
                    </span>
                  </span>
                </Link>
                {i === index && (
                  <div className="absolute right-3 top-3 z-10 rounded-full bg-page">
                    <EventLikeButton key={s.id} eventId={s.id} />
                  </div>
                )}
              </div>
            );
          })}
        </div>
        {count > 1 && (
          <>
            <button
              type="button"
              aria-label="Previous event"
              onClick={() => go(index - 1)}
              className="absolute left-3 top-1/2 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-sm hover:bg-gold hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold sm:flex"
            >
              <svg aria-hidden="true" viewBox="0 0 20 20" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12.5 4.5 7 10l5.5 5.5" /></svg>
            </button>
            <button
              type="button"
              aria-label="Next event"
              onClick={() => go(index + 1)}
              className="absolute right-3 top-1/2 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-sm hover:bg-gold hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold sm:flex"
            >
              <svg aria-hidden="true" viewBox="0 0 20 20" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2"><path d="M7.5 4.5 13 10l-5.5 5.5" /></svg>
            </button>
          </>
        )}
      </div>
      {count > 1 && (
        <div className="mt-3 flex justify-center gap-1" role="group" aria-label="Choose a featured event">
          {slides.map((s, i) => (
            <button
              key={s.id}
              type="button"
              aria-label={`Show ${s.title}`}
              aria-current={i === index ? "true" : undefined}
              onClick={() => go(i)}
              className="flex h-6 w-6 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold"
            >
              <span className={`block h-2 rounded-full transition-all ${i === index ? "w-5 bg-gold" : "w-2 bg-paper/35"}`} />
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
