"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { api, getToken, safeNext } from "@/lib/api";
import { Button } from "@/components/ui";

export function FollowOrganiser({
  organizerId,
  slug,
  name,
  count,
  following,
  returnPath,
}: {
  organizerId?: string;
  slug?: string;
  name: string;
  count?: number;
  following?: boolean;
  returnPath: string;
}) {
  const router = useRouter();
  const [on, setOn] = useState(!!following);
  const [followers, setFollowers] = useState(count ?? 0);
  if (!organizerId && !slug) return null;

  async function toggle() {
    if (!organizerId) return;
    if (!getToken()) {
      router.push(`/login?next=${encodeURIComponent(safeNext(returnPath))}&reason=follow`);
      return;
    }
    try {
      const res = await api<{ following: boolean; followerCount: number }>(`/api/v1/organizers/${organizerId}/follow`, {
        method: on ? "DELETE" : "POST",
      });
      setOn(res.following);
      setFollowers(res.followerCount);
    } catch (err) {
      toast.error((err as Error).message);
    }
  }

  return (
    <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
      {slug ? (
        <a href={`/o/${slug}`} className="text-gold underline">
          {name}
        </a>
      ) : (
        <span>{name}</span>
      )}
      <span className="text-champagne">{followers} following</span>
      <Button variant="ghost" onClick={toggle}>
        {on ? "Following" : "Follow organiser"}
      </Button>
    </div>
  );
}
