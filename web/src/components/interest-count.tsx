"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, getToken } from "@/lib/api";

export function InterestCount({
  eventId,
  count,
  mine,
}: {
  eventId: string;
  count: number;
  mine?: boolean;
}) {
  const router = useRouter();
  const [interestedCount, setCount] = useState(count);
  const [interested, setInterested] = useState(!!mine);

  async function mark() {
    if (!getToken()) {
      router.push("/login");
      return;
    }
    const result = await api<{ interestedCount: number; interested: boolean }>(`/api/v1/events/${eventId}/interest`, {
      method: "POST",
      body: JSON.stringify({ interested: !interested }),
    });
    setCount(result.interestedCount);
    setInterested(result.interested);
  }

  return (
    <div className="mt-4 flex flex-wrap items-center gap-3">
      <span className="rounded-full bg-gold px-3 py-1 text-sm font-semibold text-ink">{interestedCount} interested</span>
      <button type="button" className="rounded-full border border-gold px-4 py-1.5 text-sm font-semibold text-gold" onClick={mark}>
        {interested ? "Interested" : "Mark interested"}
      </button>
    </div>
  );
}
