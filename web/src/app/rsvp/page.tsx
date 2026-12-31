"use client";

import { InfiniteList } from "@/components/infinite-list";
import Link from "next/link";
import { useEffect, useState } from "react";
import {
  CalendarDays,
  Copy,
  MapPin,
  Plus,
  Sparkles,
  Users,
  UtensilsCrossed,
} from "lucide-react";
import { toast } from "sonner";
import { RatingBadge } from "@/components/ratings-reviews";
import { getToken } from "@/lib/api";
import {
  buildInviteUrl,
  fetchMyRsvps,
  formatRsvpDate,
  type RsvpGathering,
} from "@/lib/rsvp";

export default function MyRsvpsPage() {
  const [signedIn, setSignedIn] = useState(false);
  const [loading, setLoading] = useState(true);
  const [hosted, setHosted] = useState<RsvpGathering[]>([]);
  const [invited, setInvited] = useState<RsvpGathering[]>([]);

  useEffect(() => {
    const authed = !!getToken();
    setSignedIn(authed);
    if (!authed) {
      setLoading(false);
      return;
    }
    fetchMyRsvps()
      .then((res) => {
        setHosted(res.hosted || []);
        setInvited(res.invited || []);
      })
      .catch((err) => {
        toast.error(err instanceof Error ? err.message : "Could not load your parties & reservations.");
      })
      .finally(() => setLoading(false));
  }, []);

  async function copyLink(g: RsvpGathering) {
    const url = buildInviteUrl(g.invitePath || `/rsvp/${g.slug}`);
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Invite link copied!");
    } catch {
      toast.message(url);
    }
  }

  return (
    <main className="mx-auto max-w-4xl space-y-6 px-4 py-6 pb-24">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--gold-text)]">
            Parties, Weddings &amp; Dining
          </p>
          <h1 className="font-display text-3xl text-paper">My Parties &amp; Reservations</h1>
          <p className="mt-1 text-sm text-muted">
            Host a party or wedding with tables, dress-code checks and friend invites — or manage restaurant table bookings.
          </p>
        </div>
        <Link
          href="/rsvp/new"
          className="inline-flex min-h-11 items-center gap-2 rounded-full bg-action px-5 text-sm font-semibold text-action-fg transition-opacity hover:opacity-90"
        >
          <Plus className="size-4" aria-hidden="true" />
          Host a Party / RSVP
        </Link>
      </div>

      {!signedIn ? (
        <section className="rounded-2xl border border-line bg-card p-6 text-center">
          <h2 className="font-display text-2xl text-paper">Sign in to host or view your RSVPs</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted">
            Anyone on Azantix can host a birthday, wedding, or theme party with tables — no organiser approval needed.
          </p>
          <Link
            href="/login?next=/rsvp"
            className="mt-4 inline-flex min-h-11 items-center rounded-full bg-action px-6 text-sm font-semibold text-action-fg"
          >
            Sign in
          </Link>
        </section>
      ) : loading ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {[0, 1].map((i) => (
            <div key={i} className="h-36 animate-pulse rounded-2xl border border-line bg-card" />
          ))}
        </div>
      ) : (
        <>
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-paper">Hosting ({hosted.length})</h2>
            </div>
            {hosted.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-line bg-card p-6 text-center">
                <p className="text-sm text-muted">
                  You haven&apos;t created a party RSVP or restaurant reservation page yet.
                </p>
                <Link
                  href="/rsvp/new"
                  className="mt-3 inline-flex min-h-10 items-center gap-1.5 rounded-full bg-action px-4 text-sm font-semibold text-action-fg"
                >
                  <Plus className="size-4" aria-hidden="true" />
                  Create your first RSVP page
                </Link>
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                <InfiniteList>
                  {hosted.map((g) => (
                  <article key={g.id} className="flex flex-col justify-between rounded-2xl border border-line bg-card p-4">
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1 rounded-full border border-gold/40 bg-gold/10 px-2.5 py-0.5 text-[11px] font-semibold text-[var(--gold-text)]">
                          {g.kind === "RESTAURANT" ? (
                            <>
                              <UtensilsCrossed className="size-3" aria-hidden="true" />
                              Restaurant tables
                            </>
                          ) : (
                            <>
                              <Sparkles className="size-3" aria-hidden="true" />
                              Party / RSVP
                            </>
                          )}
                        </span>
                        {(g.pendingRequestsCount ?? 0) > 0 && (
                          <span className="rounded-full bg-action px-2.5 py-0.5 text-[11px] font-semibold text-action-fg">
                            {g.pendingRequestsCount} table request{g.pendingRequestsCount === 1 ? "" : "s"}
                          </span>
                        )}
                        {(g.offThemeCount ?? 0) > 0 && (
                          <span className="rounded-full border border-gold/40 bg-[var(--surface)] px-2.5 py-0.5 text-[11px] font-semibold text-paper">
                            {g.offThemeCount} Free Style
                          </span>
                        )}
                      </div>
                      <h3 className="font-display text-xl text-paper">{g.title}</h3>
                      <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
                        {g.eventDate && (
                          <span className="inline-flex items-center gap-1">
                            <CalendarDays className="size-3.5" aria-hidden="true" />
                            {formatRsvpDate(g.eventDate)}
                          </span>
                        )}
                        {(g.venueName || g.city) && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="size-3.5" aria-hidden="true" />
                            {[g.venueName, g.city].filter(Boolean).join(", ")}
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1">
                          <Users className="size-3.5" aria-hidden="true" />
                          {g.goingCount ?? 0} going · {g.tableCount ?? 0} tables
                        </span>
                        {g.visibility === "PUBLIC" && (g.ratingCount ?? 0) > 0 && (
                          <RatingBadge average={g.averageRating} count={g.ratingCount} />
                        )}
                      </div>
                    </div>

                    <div className="mt-4 flex flex-wrap gap-2">
                      <Link
                        href={`/rsvp/${encodeURIComponent(g.slug)}`}
                        className="inline-flex min-h-9 items-center rounded-full bg-action px-4 text-xs font-semibold text-action-fg"
                      >
                        Manage guests &amp; tables
                      </Link>
                      <button
                        type="button"
                        onClick={() => copyLink(g)}
                        className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-line bg-[var(--surface)] px-3.5 text-xs font-semibold text-paper hover:border-gold"
                      >
                        <Copy className="size-3.5" aria-hidden="true" />
                        Copy invite link
                      </button>
                    </div>
                  </article>
                ))}
                </InfiniteList>
              </div>
            )}
          </section>

          <section className="space-y-3">
            <h2 className="text-base font-semibold text-paper">Invitations &amp; My Reservations ({invited.length})</h2>
            {invited.length === 0 ? (
              <p className="rounded-2xl border border-line bg-card p-5 text-sm text-muted">
                When friends invite you to a party or you reserve a table at a restaurant, it will appear here.
              </p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                <InfiniteList>
                  {invited.map((g) => (
                  <Link
                    key={g.id}
                    href={g.invitePath || `/rsvp/${encodeURIComponent(g.slug)}`}
                    className="block rounded-2xl border border-line bg-card p-4 transition-colors hover:border-gold"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full border border-gold/40 bg-gold/10 px-2.5 py-0.5 text-[11px] font-semibold text-[var(--gold-text)]">
                        {g.myRsvpStatus || "INVITED"}
                      </span>
                      {g.myTableName && (
                        <span className="rounded-full bg-[var(--surface)] px-2.5 py-0.5 text-[11px] font-semibold text-paper">
                          Seated: {g.myTableName}
                        </span>
                      )}
                      {g.myRequestStatus === "PENDING" && (
                        <span className="rounded-full border border-line bg-[var(--surface)] px-2.5 py-0.5 text-[11px] text-muted">
                          Table request pending
                        </span>
                      )}
                    </div>
                    <h3 className="mt-2 font-display text-xl text-paper">{g.title}</h3>
                    <p className="mt-1 text-xs text-muted">
                      {[g.venueName, g.city].filter(Boolean).join(", ") || "View details & tables"}
                    </p>
                  </Link>
                ))}
                </InfiniteList>
              </div>
            )}
          </section>
        </>
      )}
    </main>
  );
}
