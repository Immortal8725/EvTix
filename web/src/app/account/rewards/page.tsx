"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api, getToken } from "@/lib/api";
import { Badge } from "@/components/ui";
import { DataSaverToggle } from "@/components/pwa";

type Entry = { points: number; reason: string; note: string; createdAt: string };
type View = { total: number; tier: string; toNext: number; friendsGoing: boolean; history: Entry[] };

export default function RewardsPage() {
  const [v, setV] = useState<View | null>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (!getToken()) return;
    api<View>("/api/v1/me/rewards").then(setV).catch((e) => setErr((e as Error).message));
  }, []);

  if (!getToken())
    return (
      <p>
        <Link href="/login?next=/account/rewards" className="text-gold">Sign in</Link> to see your points.
      </p>
    );
  if (err) return <p className="text-ember">{err}</p>;
  if (!v) return <p>Loading your points…</p>;

  async function friends(on: boolean) {
    try {
      await api("/api/v1/me/friends-going", { method: "PUT", body: JSON.stringify({ on }) });
      setV({ ...v!, friendsGoing: on });
      toast.success(on ? "Friends can now see when you're going" : "Friends going is off");
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <h1 className="font-display text-4xl">Rewards</h1>
      <div className="card p-6">
        <div className="text-xs uppercase tracking-[0.28em] text-gold">{v.tier}</div>
        <div className="mt-1 font-display text-5xl">{v.total.toLocaleString("en-ZA")} pts</div>
        <p className="mt-2 text-sm text-paper/70">
          {v.toNext > 0 ? `${v.toNext} more to the next level.` : "Top level. Legend."} 50 points for every event you go to, 100 when a friend you invite buys.
        </p>
        <Link href="/invite" className="mt-3 inline-block text-sm text-gold underline">Invite a friend</Link>
      </div>

      <section className="card space-y-3 p-5">
        <h2 className="font-display text-2xl">Settings</h2>
        <label className="flex cursor-pointer items-center justify-between gap-3 rounded-2xl border border-[var(--line)] p-3">
          <span>
            <span className="block font-semibold">Friends going</span>
            <span className="block text-sm text-paper/70">Show your first name to friends going to the same event, and see theirs. Both of you must switch it on.</span>
          </span>
          <input type="checkbox" role="switch" checked={v.friendsGoing} onChange={(e) => friends(e.target.checked)} aria-label="Friends going" />
        </label>
        <DataSaverToggle />
      </section>

      <section className="card p-5">
        <h2 className="font-display text-2xl">Points history</h2>
        {v.history.length === 0 ? (
          <p className="mt-2 text-sm text-paper/70">No points yet. Go to an event or invite a friend to start.</p>
        ) : (
          <ul className="mt-2 divide-y divide-line text-sm">
            {v.history.map((h, i) => (
              <li key={i} className="flex justify-between gap-3 py-2">
                <span>
                  {h.note}
                  <span className="block text-xs text-paper/70">{new Date(h.createdAt).toLocaleDateString("en-ZA")}</span>
                </span>
                <Badge tone="moss">+{h.points}</Badge>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
