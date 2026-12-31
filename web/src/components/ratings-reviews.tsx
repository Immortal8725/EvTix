"use client";

import { InfiniteList } from "@/components/infinite-list";
import { useCallback, useEffect, useState } from "react";
import { Star } from "lucide-react";
import { api, getToken } from "@/lib/api";
import { isSafeReviewPhotoUrl } from "@/lib/shops";
import { PhotoPicker } from "@/components/photo-picker";

export type RatingReview = {
  id: string;
  userId: string;
  stars: number;
  comment?: string | null;
  photoUrl?: string | null;
  reviewerName?: string | null;
  reviewerHandle?: string | null;
  reviewerAvatarUrl?: string | null;
  createdAt: string;
  updatedAt: string;
};

export type RatingsResponse = {
  averageRating: number | null;
  ratingCount: number;
  myRating: RatingReview | null;
  canRate?: boolean;
  isOrganiser?: boolean;
  isHost?: boolean;
  rateable?: boolean;
  organiserAverageRating?: number | null;
  organiserRatingCount?: number;
  ratings: RatingReview[];
};

const dateLabel = (iso: string) =>
  new Date(iso).toLocaleDateString("en-ZA", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Johannesburg" });

/** Compact Rich Gold "★ 4.8 (12)" badge. Renders nothing until there is at least one rating. */
export function RatingBadge({
  average,
  count,
  showCount = true,
  label,
  className = "",
}: {
  average?: number | null;
  count?: number | null;
  showCount?: boolean;
  label?: string;
  className?: string;
}) {
  if (!count || count <= 0 || average == null) return null;
  const avg = Number(average).toFixed(1);
  return (
    <span
      className={
        "inline-flex shrink-0 items-center gap-1 rounded-full border border-gold/40 bg-gold/10 px-2 py-0.5 text-[11px] font-bold text-[var(--gold-text)] " +
        className
      }
      aria-label={(label ? label + ": " : "") + avg + " out of 5 from " + count + (count === 1 ? " rating" : " ratings")}
      data-testid="rating-badge"
    >
      <Star className="size-3 fill-[var(--gold)] text-[var(--gold)]" aria-hidden="true" />
      {avg}
      {showCount && <span className="font-normal text-muted">({count})</span>}
    </span>
  );
}

/** Small badge beside the organiser name on an event page, loaded with the event's ratings. */
export function OrganiserRatingBadge({ eventId }: { eventId: string }) {
  const [data, setData] = useState<RatingsResponse | null>(null);
  useEffect(() => {
    let cancelled = false;
    api<RatingsResponse>("/api/v1/events/" + encodeURIComponent(eventId) + "/ratings")
      .then((d) => !cancelled && setData(d))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [eventId]);
  if (!data) return null;
  return <RatingBadge average={data.organiserAverageRating} count={data.organiserRatingCount} label="Organiser rating" />;
}

/** Event star summary under the title. */
export function EventRatingSummary({ eventId }: { eventId: string }) {
  const [data, setData] = useState<RatingsResponse | null>(null);
  useEffect(() => {
    let cancelled = false;
    api<RatingsResponse>("/api/v1/events/" + encodeURIComponent(eventId) + "/ratings")
      .then((d) => !cancelled && setData(d))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [eventId]);
  if (!data) return null;
  return <RatingBadge average={data.averageRating} count={data.ratingCount} label="Event rating" className="mt-2" />;
}

/**
 * Ratings & reviews section for events and public RSVP gatherings (churches), matching the
 * Services & Shops review pattern: Rich Gold 1-5 star picker, optional comment and photo.
 */
export function RatingsReviews({
  path,
  subjectName,
  kind,
}: {
  /** e.g. /api/v1/events/{id}/ratings or /api/v1/rsvp/{slug}/ratings */
  path: string;
  subjectName: string;
  kind: "event" | "gathering";
}) {
  const [data, setData] = useState<RatingsResponse | null>(null);
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState("");
  const [photo, setPhoto] = useState("");
  const [photoBusy, setPhotoBusy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [signedIn, setSignedIn] = useState(false);
  const [prefilled, setPrefilled] = useState(false);

  useEffect(() => {
    setSignedIn(!!getToken());
    api<RatingsResponse>(path)
      .then(setData)
      .catch(() => setData(null));
  }, [path]);

  useEffect(() => {
    if (prefilled || !data?.myRating) return;
    setStars(data.myRating.stars || 0);
    setComment(data.myRating.comment || "");
    setPhoto(data.myRating.photoUrl || "");
    setPrefilled(true);
  }, [data, prefilled]);

  const submit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (!stars) {
        setMsg("Choose 1 to 5 stars.");
        return;
      }
      setBusy(true);
      setMsg("");
      try {
        const res = await api<RatingsResponse>(path, {
          method: "POST",
          body: JSON.stringify({ stars, comment, photoUrl: photo || "" }),
        });
        setData(res);
        setMsg(data?.myRating ? "Your review has been updated." : "Thanks! Your review has been saved.");
      } catch (err) {
        setMsg(err instanceof Error ? err.message : "Could not save your review.");
      } finally {
        setBusy(false);
      }
    },
    [stars, comment, photo, path, data],
  );

  async function remove() {
    setBusy(true);
    setMsg("");
    try {
      const res = await api<RatingsResponse>(path + "/mine", { method: "DELETE" });
      setData(res);
      setStars(0);
      setComment("");
      setPhoto("");
      setPrefilled(false);
      setMsg("Your review has been removed.");
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Could not remove your review.");
    } finally {
      setBusy(false);
    }
  }

  if (!data) return null;
  if (kind === "gathering" && data.rateable === false) return null;

  const owner = data.isOrganiser || data.isHost;
  const showForm = signedIn && !owner;

  return (
    <section className="mt-8 space-y-3" aria-labelledby="ratings-reviews-title" data-testid="ratings-reviews">
      <div className="flex flex-wrap items-center gap-3">
        <h2 id="ratings-reviews-title" className="scroll-mt-20 font-display text-3xl">Ratings &amp; reviews</h2>
        {data.ratingCount > 0 ? (
          <RatingBadge average={data.averageRating} count={data.ratingCount} />
        ) : (
          <span className="text-sm text-muted">No ratings yet</span>
        )}
      </div>

      {showForm && (
        <form onSubmit={submit} className="space-y-3 rounded-2xl border border-line bg-card p-4" data-testid="review-composer">
          <h3 className="text-base font-bold text-paper">{data.myRating ? "Update your review" : "Rate " + subjectName}</h3>
          <div className="flex items-center gap-1.5" role="radiogroup" aria-label="Your rating">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={stars === n}
                aria-label={n + (n === 1 ? " star" : " stars")}
                onClick={() => setStars(n)}
                className="p-1"
              >
                <Star className={"size-7 " + (n <= stars ? "fill-[var(--gold)] text-[var(--gold)]" : "text-muted")} />
              </button>
            ))}
            {stars > 0 && <span className="ml-2 text-xs font-semibold text-muted">{stars} / 5</span>}
          </div>
          <textarea
            rows={3}
            value={comment}
            maxLength={500}
            onChange={(e) => setComment(e.target.value)}
            placeholder={kind === "gathering" ? "How was the gathering? (optional)" : "How was the event? (optional)"}
            aria-label="Your review (optional)"
            className="w-full rounded-xl border border-line bg-input p-3 text-sm text-paper placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-gold"
          />
          <PhotoPicker
            value={photo}
            onChange={setPhoto}
            label="Add photo (optional)"
            hint="Share a photo from the day — take one or choose from your gallery."
            onBusyChange={setPhotoBusy}
          />
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="submit"
              disabled={busy || photoBusy}
              className="inline-flex min-h-9 items-center rounded-xl bg-[#059669] px-4 text-xs font-semibold text-[#121212] hover:bg-[#10B981] disabled:opacity-60"
            >
              {busy ? "Saving…" : photoBusy ? "Uploading photo…" : data.myRating ? "Update review" : "Submit review"}
            </button>
            {data.myRating && (
              <button
                type="button"
                disabled={busy}
                onClick={remove}
                className="inline-flex min-h-9 items-center rounded-xl border border-line px-4 text-xs font-semibold text-paper hover:border-gold disabled:opacity-60"
              >
                Delete my review
              </button>
            )}
          </div>
          {msg && <p className="text-xs font-semibold text-[var(--gold-text)]">{msg}</p>}
        </form>
      )}
      {!signedIn && (
        <p className="text-sm text-muted">
          <a className="text-gold underline" href={"/login?next=" + encodeURIComponent(typeof window !== "undefined" ? window.location.pathname : "/")}>
            Sign in
          </a>{" "}
          to rate {subjectName}.
        </p>
      )}
      {signedIn && owner && (
        <p className="text-sm text-muted">
          {kind === "gathering" ? "Guests' ratings of your gathering show here." : "Guests' ratings of your event show here."}
        </p>
      )}

      {data.ratings.length === 0 ? (
        <div className="rounded-2xl border border-line bg-card p-6 text-center text-sm text-muted">
          No reviews yet. Be the first to review {subjectName}.
        </div>
      ) : (
        <ul className="space-y-2">
          <InfiniteList as="li">
            {data.ratings.map((r) => (
            <li key={r.id} className="rounded-2xl border border-line bg-card p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="truncate text-sm font-bold text-paper">{r.reviewerName || "Azantix member"}</span>
                  {r.reviewerHandle && <span className="text-xs text-muted">@{r.reviewerHandle}</span>}
                </div>
                <span className="flex items-center gap-2 text-xs text-muted">
                  <span className="inline-flex items-center gap-0.5" aria-label={r.stars + " out of 5"}>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <Star key={n} className={"size-3.5 " + (n <= r.stars ? "fill-[var(--gold)] text-[var(--gold)]" : "text-muted/50")} aria-hidden="true" />
                    ))}
                  </span>
                  {dateLabel(r.updatedAt || r.createdAt)}
                </span>
              </div>
              {r.comment && <p className="mt-2 whitespace-pre-wrap text-sm text-paper/85">{r.comment}</p>}
              {r.photoUrl && isSafeReviewPhotoUrl(r.photoUrl) && (
                <a
                  href={r.photoUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-3 block w-fit overflow-hidden rounded-xl border border-line bg-[var(--surface)]"
                  aria-label={"Open photo from " + (r.reviewerName || "this reviewer") + "'s review"}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={r.photoUrl} alt={"Photo from " + (r.reviewerName || "a reviewer") + "'s review"} loading="lazy" className="max-h-72 w-auto max-w-full object-cover" />
                </a>
              )}
            </li>
          ))}
          </InfiniteList>
        </ul>
      )}
    </section>
  );
}
