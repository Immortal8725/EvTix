import { useState } from "react";
import { Stars } from "@/components/azantix/pieces";
import { EMPTY_REVIEWS, useAz } from "@/lib/azantix/store";

export function ReviewBox({ target }: { target: string }) {
  const written = useAz((s) => s.reviews?.[target] ?? EMPTY_REVIEWS);
  const write = useAz((s) => s.writeReview);
  const signedIn = useAz((s) => s.signedIn !== false && !!s.sessionId);
  const [rating, setRating] = useState(5);
  const [text, setText] = useState("");

  return (
    <div className="space-y-3">
      {written.map((review) => (
        <div key={review.id} className="rounded-2xl border border-line p-3 text-sm">
          <Stars value={review.rating} /> <span className="font-semibold">{review.author}</span>
          <p className="mt-1">{review.text}</p>
        </div>
      ))}
      {signedIn ? (
        <form
          className="space-y-2"
          onSubmit={(event) => {
            event.preventDefault();
            write(target, rating, text);
            setText("");
          }}
        >
          <div className="flex gap-1" role="group" aria-label="Rating">
            {[1, 2, 3, 4, 5].map((score) => (
              <button
                key={score}
                type="button"
                aria-pressed={rating === score}
                onClick={() => setRating(score)}
                className={`min-h-11 min-w-11 rounded-full text-sm font-semibold ${rating === score ? "bg-gold text-ink" : "border border-line"}`}
              >
                {score}
              </button>
            ))}
          </div>
          <label className="block text-sm">
            Your review
            <textarea
              value={text}
              onChange={(event) => setText(event.target.value)}
              maxLength={400}
              required
              className="mt-1 min-h-20 w-full rounded-xl border border-line bg-raised px-3 py-2"
            />
          </label>
          <button type="submit" className="min-h-11 rounded-full bg-gold px-5 text-sm font-semibold text-ink">
            Post review
          </button>
        </form>
      ) : (
        <p className="text-sm text-muted">Sign in to write a review.</p>
      )}
    </div>
  );
}
