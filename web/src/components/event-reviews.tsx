"use client";

import { InfiniteList } from "@/components/infinite-list";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api, getToken } from "@/lib/api";
import { averageLabel, stars } from "@/lib/trust";
import { Button, Textarea } from "@/components/ui";
import { CommentReactions } from "@/components/reactions";
import { MentionText } from "@/components/social-phases-ui";

type Review = { id: string; rating: number; comment?: string; name: string; createdAt: string; eventTitle?: string; eventSlug?: string };
type Reviews = { average: number | null; count: number; reviews: Review[]; canReview?: boolean };

const dateLabel = (iso: string) => new Date(iso).toLocaleDateString("en-ZA", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Johannesburg" });

/** Ratings for one event, or every event by an organiser. Attendees can review once the event is over. */
export function EventReviews({ eventId, organiserSlug, hideWhenEmpty }: { eventId?: string; organiserSlug?: string; hideWhenEmpty?: boolean }) {
  const path = eventId ? `/api/v1/events/${eventId}/reviews` : `/api/v1/organiser-reviews/${organiserSlug}`;
  const [data, setData] = useState<Reviews | null>(null);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<Reviews>(path).then(setData).catch(() => setData({ average: null, count: 0, reviews: [] }));
  }, [path]);

  // The section only renders once reviews load, so a link to #reviews-title (the comment icon on the
  // home feed) arrives before the anchor exists. Scroll to it once it is on the page.
  useEffect(() => {
    if (!data || window.location.hash !== "#reviews-title") return;
    document.getElementById("reviews-title")?.scrollIntoView({ block: "start" });
  }, [data]);

  async function submit() {
    if (!rating) {
      toast.error("Choose 1 to 5 stars");
      return;
    }
    setBusy(true);
    try {
      setData(await api<Reviews>(path, { method: "POST", body: JSON.stringify({ rating, comment }) }));
      toast.success("Thanks, your review is up");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (!data) return null;
  // Event pages now lead with Ratings & reviews; older ticket-holder reviews only show when there are some.
  if (hideWhenEmpty && data.count === 0 && !(data.canReview && getToken())) return null;
  const returnPath = window.location.pathname + "#reviews-title";

  return (
    <section className="mt-8 space-y-3" aria-labelledby="reviews-title">
      <div className="flex flex-wrap items-baseline gap-3">
        <h2 id="reviews-title" className="scroll-mt-20 font-display text-3xl">Reviews</h2>
        <p className="text-sm text-paper/80">
          {data.count > 0 && <span className="mr-1 text-gold-2" aria-hidden>{stars(data.average ?? 0)}</span>}
          {averageLabel(data.average, data.count)}
        </p>
      </div>
      {data.canReview && getToken() && (
        <div className="card space-y-3 p-4">
          <p className="font-semibold">How was it?</p>
          <div className="flex gap-1" role="radiogroup" aria-label="Your rating">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={rating === n}
                aria-label={`${n} ${n === 1 ? "star" : "stars"}`}
                onClick={() => setRating(n)}
                className={`text-3xl leading-none ${n <= rating ? "text-gold-2" : "text-paper/70"}`}
              >
                ★
              </button>
            ))}
          </div>
          <Textarea value={comment} maxLength={1000} onChange={(e) => setComment(e.target.value)} placeholder="What stood out? (optional)" />
          <Button disabled={busy} onClick={submit}>Post review</Button>
          <p className="text-xs text-paper/70">Only people whose ticket was scanned at the door can review. Your first name shows with it.</p>
        </div>
      )}
      {data.count === 0 && !data.canReview && (
        <p className="text-sm text-paper/75">{organiserSlug ? "Reviews from past events show here." : "Reviews open to ticket holders once the event is over."}</p>
      )}
      <ul className="space-y-2">
        <InfiniteList as="li">
          {data.reviews.map((r) => (
          <li key={r.id} className="card p-4">
            <p className="text-sm">
              <span className="text-gold-2" aria-label={`${r.rating} out of 5`}>{stars(r.rating)}</span>{" "}
              <span className="font-semibold">{r.name}</span> <span className="text-paper/70">· {dateLabel(r.createdAt)}</span>
              {r.eventTitle && <span className="text-paper/70"> · {r.eventTitle}</span>}
            </p>
            {r.comment && <p className="mt-1 whitespace-pre-wrap text-paper/85"><MentionText text={r.comment} /></p>}
            <CommentReactions id={r.id} about={r.name + "'s review"} returnPath={returnPath} />
          </li>
        ))}
        </InfiniteList>
      </ul>
      {data.reviews.length > 0 && <p className="text-xs text-paper/70">Your reactions are private and kept on this device only. No counts are shown.</p>}
    </section>
  );
}
