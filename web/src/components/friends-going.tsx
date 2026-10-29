"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api, getToken } from "@/lib/api";
import { friendsLine } from "@/lib/reach";

export function FriendsGoing({ eventId }: { eventId: string }) {
  const [d, setD] = useState<{ optedIn: boolean; friends: string[] } | null>(null);
  useEffect(() => {
    if (!getToken()) return;
    api<{ optedIn: boolean; friends: string[] }>(`/api/v1/me/friends-going/${eventId}`).then(setD).catch(() => undefined);
  }, [eventId]);
  if (!d) return null;
  if (!d.optedIn)
    return (
      <p className="text-sm text-paper/70">
        See which friends are going: <Link className="text-gold underline" href="/account/rewards">switch on friends going</Link>
      </p>
    );
  if (!d.friends.length) return null;
  return <p className="rounded-full border border-gold/40 px-3 py-1 text-sm">👋 {friendsLine(d.friends)}</p>;
}
