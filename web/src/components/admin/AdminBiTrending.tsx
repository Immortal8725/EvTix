"use client";

import Link from "next/link";
import { useState } from "react";
import { Flame, MapPin, MessageSquare, Sparkles, Trophy, Heart } from "lucide-react";
import { Badge } from "@/components/ui";
import { formatCount, formatZarCents, type BiTrending } from "@/lib/admin-bi";

function RankPill({ index }: { index: number }) {
  const isTop = index === 0;
  return (
    <span
      className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
        isTop ? "bg-gold text-ink" : "bg-white/10 text-paper/80"
      }`}
    >
      #{index + 1}
    </span>
  );
}

/**
 * Live Trending & Leaderboards section for Super Admin BI:
 * #1 Top Posters/Creators, #1 Trending Events by Area, #1 Trending Places in SA (Venues & Cities), and Top Posts.
 */
export function AdminBiTrending({
  trending,
  cityFilter,
  onSelectCity,
}: {
  trending: BiTrending;
  cityFilter: string;
  onSelectCity: (city: string) => void;
}) {
  const [placeTab, setPlaceTab] = useState<"venues" | "cities">("venues");

  return (
    <section className="space-y-4" aria-label="Trending and Leaderboards">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Flame className="h-5 w-5 text-gold" />
          <h2 className="font-display text-2xl">Trending &amp; Leaderboards</h2>
        </div>
        <p className="text-xs text-paper/70">
          Live rankings across South Africa{cityFilter !== "all" ? ` · Filtered to ${cityFilter}` : ""}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* 1. #1 Top Posters / Creators */}
        <div className="card p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Trophy className="h-4 w-4 text-gold" />
              <h3 className="font-display text-lg">Top Posters &amp; Creators</h3>
            </div>
            <Badge tone="gold">Posts + Engagement</Badge>
          </div>
          {!trending.topPosters.length ? (
            <p className="py-6 text-center text-sm text-paper/70">No posts recorded in this period.</p>
          ) : (
            <ol className="space-y-2.5">
              {trending.topPosters.slice(0, 5).map((p, idx) => (
                <li
                  key={p.userId}
                  className="flex items-center justify-between gap-3 rounded-xl border border-line/60 bg-page/60 px-3 py-2.5"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <RankPill index={idx} />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">
                        {p.displayName}{" "}
                        {p.handle && <span className="font-normal text-paper/70">@{p.handle}</span>}
                      </p>
                      <p className="truncate text-xs text-paper/70">
                        {p.roleBadge}
                        {p.city ? ` · ${p.city}` : ""}
                      </p>
                    </div>
                  </div>
                  <div className="shrink-0 text-right text-xs">
                    <p className="font-semibold text-paper">{formatCount(p.postsCount)} posts</p>
                    <p className="text-paper/70">
                      {formatCount(p.reactionsReceived)} react · {formatCount(p.commentsReceived)} cmt
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </div>

        {/* 2. #1 Trending Events by Area */}
        <div className="card p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-gold" />
              <h3 className="font-display text-lg">Trending Events by Area</h3>
            </div>
            <Badge tone="moss">Sales + Interactions</Badge>
          </div>
          {!trending.trendingEvents.length ? (
            <p className="py-6 text-center text-sm text-paper/70">No published events trending in this filter.</p>
          ) : (
            <ol className="space-y-2.5">
              {trending.trendingEvents.slice(0, 5).map((ev, idx) => (
                <li
                  key={ev.eventId}
                  className="flex items-center justify-between gap-3 rounded-xl border border-line/60 bg-page/60 px-3 py-2.5"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <RankPill index={idx} />
                    <div className="min-w-0">
                      <Link
                        href={ev.slug ? `/events/${ev.slug}` : "/admin/events"}
                        className="block truncate text-sm font-semibold hover:text-gold"
                      >
                        {ev.title}
                      </Link>
                      <p className="truncate text-xs text-paper/70">
                        {ev.city} · {ev.venueName}
                      </p>
                    </div>
                  </div>
                  <div className="shrink-0 text-right text-xs">
                    <p className="font-semibold text-gold">{formatZarCents(ev.revenueCents)}</p>
                    <p className="text-paper/70">
                      {formatCount(ev.ticketsSold)} tix · {formatCount(ev.feedInteractions)} views
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </div>

        {/* 3. #1 Trending Places in SA (Venues & Cities) */}
        <div className="card p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <MapPin className="h-4 w-4 text-gold" />
              <h3 className="font-display text-lg">Trending Places in SA</h3>
            </div>
            <div className="inline-flex rounded-full border border-line bg-page p-0.5 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setPlaceTab("venues")}
                className={`rounded-full px-2.5 py-0.5 transition ${placeTab === "venues" ? "bg-gold text-ink" : "text-paper/70 hover:text-paper"}`}
              >
                Venues
              </button>
              <button
                type="button"
                onClick={() => setPlaceTab("cities")}
                className={`rounded-full px-2.5 py-0.5 transition ${placeTab === "cities" ? "bg-gold text-ink" : "text-paper/70 hover:text-paper"}`}
              >
                Cities
              </button>
            </div>
          </div>

          {placeTab === "venues" ? (
            !trending.trendingVenues.length ? (
              <p className="py-6 text-center text-sm text-paper/70">No venue activity recorded yet.</p>
            ) : (
              <ol className="space-y-2.5">
                {trending.trendingVenues.slice(0, 5).map((v, idx) => (
                  <li
                    key={`${v.venueName}-${v.city}`}
                    className="flex items-center justify-between gap-3 rounded-xl border border-line/60 bg-page/60 px-3 py-2.5"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <RankPill index={idx} />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">{v.venueName}</p>
                        <button
                          type="button"
                          onClick={() => onSelectCity(v.city)}
                          className="text-xs text-paper/70 hover:text-gold"
                        >
                          {v.city}
                        </button>
                      </div>
                    </div>
                    <div className="shrink-0 text-right text-xs">
                      <p className="font-semibold text-paper">{formatCount(v.ticketsSold)} tickets</p>
                      <p className="text-paper/70">
                        {formatCount(v.eventsCount)} events · {formatZarCents(v.revenueCents)}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            )
          ) : !trending.trendingCities.length ? (
            <p className="py-6 text-center text-sm text-paper/70">No city activity recorded yet.</p>
          ) : (
            <ol className="space-y-2.5">
              {trending.trendingCities.slice(0, 5).map((c, idx) => (
                <li
                  key={c.city}
                  className="flex items-center justify-between gap-3 rounded-xl border border-line/60 bg-page/60 px-3 py-2.5"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <RankPill index={idx} />
                    <button
                      type="button"
                      onClick={() => onSelectCity(c.city)}
                      className="truncate text-left text-sm font-semibold hover:text-gold"
                    >
                      {c.city}
                    </button>
                  </div>
                  <div className="shrink-0 text-right text-xs">
                    <p className="font-semibold text-paper">
                      {formatCount(c.eventsCount)} ev · {formatCount(c.postsCount)} posts
                    </p>
                    <p className="text-paper/70">
                      {formatCount(c.ticketsSold)} tix · {formatCount(c.interactionsCount)} signals
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </div>

        {/* 4. Top Performing Posts */}
        <div className="card p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-gold" />
              <h3 className="font-display text-lg">Top Performing Posts</h3>
            </div>
            <Badge tone="mute">Reactions &amp; Comments</Badge>
          </div>
          {!trending.topPosts.length ? (
            <p className="py-6 text-center text-sm text-paper/70">No community posts in this range.</p>
          ) : (
            <ol className="space-y-2.5">
              {trending.topPosts.slice(0, 5).map((post, idx) => (
                <li
                  key={post.postId}
                  className="space-y-1 rounded-xl border border-line/60 bg-page/60 px-3 py-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <RankPill index={idx} />
                      <span className="truncate text-xs font-semibold">
                        {post.authorName}
                        {post.authorHandle ? ` (@${post.authorHandle})` : ""}
                      </span>
                      {post.city && <span className="shrink-0 text-xs text-paper/70">· {post.city}</span>}
                    </div>
                    <div className="flex shrink-0 items-center gap-2.5 text-xs text-paper/75">
                      <span className="inline-flex items-center gap-1">
                        <Heart className="h-3 w-3 text-gold" /> {formatCount(post.reactionsCount)}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MessageSquare className="h-3 w-3 text-paper/70" /> {formatCount(post.commentsCount)}
                      </span>
                    </div>
                  </div>
                  <p className="line-clamp-2 pl-8 text-xs text-paper/75">
                    {post.captionPreview || "(Photo post)"}
                  </p>
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>
    </section>
  );
}
