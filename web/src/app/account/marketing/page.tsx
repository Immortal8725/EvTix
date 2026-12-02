"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui";
import { api, when } from "@/lib/api";
import { AZANTIX_WORDING, sortConsents, type Consent } from "@/lib/consent";

export default function MarketingConsents() {
  const [list, setList] = useState<Consent[] | null>(null);

  async function load() {
    try {
      const r = await api<{ consents: Consent[] }>("/api/v1/me/marketing");
      setList(sortConsents(r.consents));
    } catch (e) {
      toast.error((e as Error).message);
    }
  }
  useEffect(() => {
    load();
  }, []);

  async function set(org: string | null, granted: boolean) {
    try {
      await api(`/api/v1/me/marketing/${org ?? "azantix"}`, { method: "PUT", body: JSON.stringify({ granted, source: "settings" }) });
      toast.success(granted ? "Opted in" : "Opted out. You won't get these messages again.");
      load();
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  const azantix = list?.find((c) => c.organizerId === null);
  return (
    <div className="mx-auto max-w-lg space-y-5">
      <h1 className="font-display text-4xl">Who may message you</h1>
      <p className="text-paper/70">
        Each organiser asks separately. Organisers you bought from may tell you about similar events until you say stop. Azantix only
        tells you about other organisers&apos; events if you say yes below.
      </p>
      <nav aria-label="Messages" className="flex flex-wrap gap-2 text-sm">
        <Link href="/account/notifications" className="rounded-full border border-line px-4 py-1.5 hover:border-gold">Inbox</Link>
        <Link href="/account/nearby-alerts" className="rounded-full border border-line px-4 py-1.5 hover:border-gold">Nearby alerts</Link>
      </nav>
      <section aria-labelledby="az" className="card space-y-3 p-5">
        <h2 id="az" className="font-display text-2xl">Azantix</h2>
        <p className="text-sm text-paper/80">{AZANTIX_WORDING}</p>
        <p className="text-sm">Now: {azantix?.status === "granted" ? "Yes" : "No"}</p>
        <Button onClick={() => set(null, azantix?.status !== "granted")}>
          {azantix?.status === "granted" ? "Stop Azantix messages" : "Yes, keep me posted"}
        </Button>
      </section>
      <h2 className="font-display text-2xl">Organisers</h2>
      {list === null ? (
        <p>Loading…</p>
      ) : (
        <ul className="space-y-3">
          {list
            .filter((c) => c.organizerId)
            .map((c) => (
              <li key={c.organizerId} className="card flex items-center justify-between gap-3 p-4">
                <div>
                  <p className="font-semibold">{c.organizer}</p>
                  <p className="text-sm text-paper/70">
                    {c.status === "granted" ? "May message you" : "Opted out"} · since {when(c.updatedAt)}
                  </p>
                </div>
                <Button variant="ghost" onClick={() => set(c.organizerId, c.status !== "granted")}>
                  {c.status === "granted" ? "Stop" : "Allow"}
                </Button>
              </li>
            ))}
          {!list.some((c) => c.organizerId) && <li className="text-paper/70">You haven&apos;t opted in to any organiser yet.</li>}
        </ul>
      )}
    </div>
  );
}
