"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api, getToken, rememberInterest, safeNext, takeInterest } from "@/lib/api";

export function InterestCount({
  eventId,
  slug,
  count,
  mine,
  holders,
}: {
  eventId: string;
  slug: string;
  count: number;
  mine?: boolean;
  holders?: number;
}) {
  const router = useRouter();
  const [interestedCount, setCount] = useState(count);
  const [interested, setInterested] = useState(!!mine);

  async function send(next: boolean) {
    const result = await api<{ interestedCount: number; interested: boolean }>(`/api/v1/events/${eventId}/interest`, {
      method: "POST",
      body: JSON.stringify({ interested: next }),
    });
    setCount(result.interestedCount);
    setInterested(result.interested);
  }

  useEffect(() => {
    if (getToken() && takeInterest(eventId)) {
      send(true).catch(() => {});
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per id; load/send only read state
  }, [eventId]);

  async function mark() {
    if (!getToken()) {
      rememberInterest(eventId);
      router.push(`/login?next=${encodeURIComponent(safeNext(`/events/${slug}`))}&reason=interest`);
      return;
    }
    await send(!interested);
  }

  return (
    <div className="mt-4 flex flex-wrap items-center gap-3">
      {interestedCount > 0 && (
        <span className="rounded-full bg-gold px-3 py-1 text-sm font-semibold text-ink">{interestedCount} interested</span>
      )}
      {!!holders && holders > 0 && (
        <span className="rounded-full border border-line px-3 py-1 text-sm text-muted">{holders} have tickets</span>
      )}
      <button type="button" className="rounded-full border border-gold px-4 py-1.5 text-sm font-semibold text-gold" onClick={mark}>
        {interested ? "Interested" : "Mark interested"}
      </button>
    </div>
  );
}
