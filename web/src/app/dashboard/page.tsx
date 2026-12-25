"use client";

import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowRight, BarChart3, ChevronRight, MessageCircle, Sparkles } from "lucide-react";
import { getToken } from "@/lib/api";
import { SocialAvatar } from "@/components/social-ui";
import { formatStatCount } from "@/lib/profile-grid";
import {
  fetchCreatorDashboard,
  formatDeltaLabel,
  formatZarFromCents,
  ringStrokeDashoffset,
  type CreatorDashboardResponse,
  type DashboardRange,
} from "@/lib/social-suite";

const PREVIEW_DASHBOARD: CreatorDashboardResponse = {
  creator: {
    handle: "sandile_za",
    displayName: "Sandile Bramwell",
    avatarUrl: null,
    followerCount: 5900,
    postsCount: 48,
  },
  unansweredComments: [
    {
      id: "uc-1",
      postId: "post-1",
      postSnippet: "Pretoria Amapiano rooftop launch",
      commentSnippet: "Are early-bird tickets still open?",
      actorHandle: "thabo_m",
      actorName: "Thabo Mokoena",
      createdAt: new Date(Date.now() - 45 * 60 * 1000).toISOString(),
    },
    {
      id: "uc-2",
      postId: "post-1",
      postSnippet: "Pretoria Amapiano rooftop launch",
      commentSnippet: "See you there! Can we bring a squad?",
      actorHandle: "lerato_k",
      actorName: "Lerato Khumalo",
      createdAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
    },
  ],
  thisWeek: {
    postsCount: 2,
    postsTarget: 5,
    commentsCount: 6,
    commentsTarget: 10,
    reactionsCount: 8,
    reactionsTarget: 10,
  },
  analytics: {
    range: "28d",
    views: 1866,
    viewsDeltaPct: 594,
    engagement: 124,
    engagementDeltaPct: 933,
    follows: 11,
    followsDeltaPct: 22,
    earningsCents: 0,
    earningsDeltaPct: 0,
  },
};

const RANGES: { id: DashboardRange; label: string }[] = [
  { id: "28d", label: "28 days" },
  { id: "7d", label: "7 days" },
  { id: "today", label: "Today" },
];

function ProgressRing({
  label,
  value,
  target,
  strokeClass,
}: {
  label: string;
  value: number;
  target: number;
  strokeClass: string;
}) {
  const { circumference, offset } = ringStrokeDashoffset(value, target, 34);
  return (
    <div className="flex flex-col items-center gap-2">
      <div className="relative flex size-20 items-center justify-center">
        <svg className="size-20 -rotate-90" viewBox="0 0 80 80" aria-hidden="true">
          <circle
            cx="40"
            cy="40"
            r="34"
            fill="none"
            stroke="currentColor"
            strokeWidth="6"
            className="text-line/70"
          />
          <circle
            cx="40"
            cy="40"
            r="34"
            fill="none"
            stroke="currentColor"
            strokeWidth="6"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            className={strokeClass}
          />
        </svg>
        <span className="absolute text-sm font-bold text-paper">
          {value}/{target}
        </span>
      </div>
      <span className="text-xs font-medium text-muted">{label}</span>
    </div>
  );
}

function KpiCard({
  label,
  value,
  deltaPct,
}: {
  label: string;
  value: string;
  deltaPct: number;
}) {
  const delta = formatDeltaLabel(deltaPct);
  const tone =
    delta.direction === "up"
      ? "text-emerald-500"
      : delta.direction === "down"
        ? "text-rose-400"
        : "text-muted";

  return (
    <div className="rounded-2xl border border-line bg-[var(--surface)] p-4">
      <p className="text-xs font-medium text-muted">{label}</p>
      <div className="mt-2 flex items-baseline justify-between gap-2">
        <p className="truncate text-xl font-bold tracking-tight text-paper">{value}</p>
        <span className={"shrink-0 text-xs font-semibold " + tone}>{delta.text}</span>
      </div>
    </div>
  );
}

function CreatorDashboardInner() {
  const searchParams = useSearchParams();
  const isPreview = searchParams.get("preview") === "sample";

  const [authed, setAuthed] = useState<boolean | null>(isPreview ? true : null);
  const [range, setRange] = useState<DashboardRange>("28d");
  const [data, setData] = useState<CreatorDashboardResponse | null>(isPreview ? PREVIEW_DASHBOARD : null);
  const [loading, setLoading] = useState(!isPreview);
  const [error, setError] = useState("");

  useEffect(() => {
    if (isPreview) return;
    const signedIn = !!getToken();
    setAuthed(signedIn);
    if (!signedIn) return;
    let live = true;
    setLoading(true);
    setError("");
    fetchCreatorDashboard(range)
      .then((res) => {
        if (live) setData(res);
      })
      .catch(() => {
        if (live) setError("Could not load your Creator Dashboard right now.");
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [range, isPreview]);

  if (authed === false) {
    return (
      <div className="mx-auto max-w-md space-y-4 px-4 py-14 text-center">
        <span className="mx-auto flex size-14 items-center justify-center rounded-full border border-gold/40 bg-gold/10 text-[var(--gold-text)]">
          <BarChart3 className="size-7" aria-hidden="true" />
        </span>
        <h1 className="font-display text-3xl text-paper">Creator Dashboard</h1>
        <p className="text-sm text-muted">
          Sign in to track your real post views, engagement, new followers, and ZAR earnings.
        </p>
        <Link
          href="/login?next=/dashboard"
          className="inline-flex min-h-11 items-center rounded-xl bg-action px-6 text-sm font-semibold text-action-fg hover:bg-action-hover"
        >
          Sign in
        </Link>
      </div>
    );
  }

  const unanswered = data?.unansweredComments ?? [];
  const analytics = data?.analytics;
  const week = data?.thisWeek;

  return (
    <div className="mx-auto max-w-lg space-y-5 px-4 pb-24 pt-3">
      <header className="flex items-center justify-between">
        <h1 className="font-display text-2xl tracking-tight text-paper">Creator Dashboard</h1>
        <Link
          href="/profile"
          className="inline-flex min-h-8 items-center gap-1 rounded-full border border-line bg-[var(--surface)] px-3 text-xs font-semibold text-paper hover:border-gold"
        >
          Profile
          <ChevronRight className="size-3.5 text-[var(--gold-text)]" aria-hidden="true" />
        </Link>
      </header>

      {isPreview && (
        <div className="rounded-xl border border-gold/40 bg-gold/10 px-3 py-1.5 text-xs font-semibold text-[var(--gold-text)]">
          Preview sample — Azantix Creator Dashboard (real views, engagement, follows &amp; ZAR earnings)
        </div>
      )}

      {error && (
        <p className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
          {error}
        </p>
      )}

      {loading && !data ? (
        <p className="py-8 text-sm text-muted">Loading your metrics…</p>
      ) : data ? (
        <>
          {/* Creator identity strip */}
          <Link
            href="/profile"
            className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-[var(--surface)] p-3.5 transition-colors hover:border-gold"
          >
            <div className="flex min-w-0 items-center gap-3">
              <SocialAvatar name={data.creator.displayName} src={data.creator.avatarUrl} size="md" />
              <div className="min-w-0">
                <p className="truncate text-base font-bold text-paper">{data.creator.displayName}</p>
                <p className="text-xs text-muted">
                  {formatStatCount(data.creator.followerCount)} followers · {formatStatCount(data.creator.postsCount)} posts
                </p>
              </div>
            </div>
            <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden="true" />
          </Link>

          {/* Creator nudge card: real unanswered comments */}
          <section
            aria-label="Creator assistant"
            className="rounded-2xl border border-gold/35 bg-[var(--surface)] p-4"
          >
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--gold-text)]">
              <Sparkles className="size-4" aria-hidden="true" />
              <span>Creator assistant</span>
            </div>
            {unanswered.length > 0 ? (
              <>
                <h2 className="mt-1.5 text-base font-bold text-paper">
                  Your viewers are waiting
                </h2>
                <p className="mt-1 text-sm text-muted">
                  You have{" "}
                  <strong className="font-semibold text-paper">
                    {unanswered.length} {unanswered.length === 1 ? "comment" : "comments"}
                  </strong>{" "}
                  waiting for a reply. Quick replies boost your reach on the For You feed.
                </p>
                <Link
                  href={isPreview ? "#" : "/posts?post=" + encodeURIComponent(unanswered[0].postId)}
                  onClick={(e) => isPreview && e.preventDefault()}
                  className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-line bg-page px-3.5 py-2.5 text-sm transition-colors hover:border-gold"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <MessageCircle className="size-4 shrink-0 text-[var(--gold-text)]" aria-hidden="true" />
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-paper">
                        Reply to {unanswered[0].actorName}
                      </p>
                      <p className="truncate text-xs text-muted">
                        &ldquo;{unanswered[0].commentSnippet}&rdquo;
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="size-4 shrink-0 text-[var(--gold-text)]" aria-hidden="true" />
                </Link>
              </>
            ) : (
              <>
                <h2 className="mt-1.5 text-base font-bold text-paper">You&apos;re all caught up</h2>
                <p className="mt-1 text-sm text-muted">
                  Every comment on your posts has been answered. Share a quick update or photo to keep your audience engaged.
                </p>
              </>
            )}
          </section>

          {/* This week: 3 circular SVG progress rings */}
          {week && (
            <section aria-label="This week progress" className="rounded-2xl border border-line bg-[var(--surface)] p-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-paper">This week</h2>
                <span className="text-xs text-muted">Last 7 days</span>
              </div>
              <div className="mt-4 grid grid-cols-3 gap-3">
                <ProgressRing
                  label="Posts"
                  value={week.postsCount}
                  target={week.postsTarget}
                  strokeClass="text-gold"
                />
                <ProgressRing
                  label="Comments"
                  value={week.commentsCount}
                  target={week.commentsTarget}
                  strokeClass="text-sky-400"
                />
                <ProgressRing
                  label="Reactions"
                  value={week.reactionsCount}
                  target={week.reactionsTarget}
                  strokeClass="text-rose-400"
                />
              </div>
            </section>
          )}

          {/* Analytics: 28 days / 7 days / Today pills + 4 real KPI cards */}
          {analytics && (
            <section aria-label="Analytics" className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-paper">Analytics</h2>
              </div>

              <div className="flex items-center gap-2" role="tablist" aria-label="Analytics date range">
                {RANGES.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    role="tab"
                    aria-selected={range === r.id}
                    onClick={() => setRange(r.id)}
                    className={"min-h-9 rounded-full px-4 text-xs font-semibold transition-colors " + (range === r.id ? "bg-gold text-ink" : "border border-line bg-[var(--surface)] text-paper hover:border-gold")}
                  >
                    {r.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <KpiCard
                  label="Views"
                  value={analytics.views.toLocaleString("en-ZA")}
                  deltaPct={analytics.viewsDeltaPct}
                />
                <KpiCard
                  label="Approximate earnings"
                  value={formatZarFromCents(analytics.earningsCents)}
                  deltaPct={analytics.earningsDeltaPct}
                />
                <KpiCard
                  label="Engagement"
                  value={analytics.engagement.toLocaleString("en-ZA")}
                  deltaPct={analytics.engagementDeltaPct}
                />
                <KpiCard
                  label="Follows"
                  value={analytics.follows.toLocaleString("en-ZA")}
                  deltaPct={analytics.followsDeltaPct}
                />
              </div>
            </section>
          )}
        </>
      ) : null}
    </div>
  );
}

export default function CreatorDashboardPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-lg px-4 py-8 text-sm text-muted">Loading dashboard…</div>}>
      <CreatorDashboardInner />
    </Suspense>
  );
}
