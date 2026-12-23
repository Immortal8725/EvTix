"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Bell, ChevronLeft } from "lucide-react";
import { DigestCard } from "@/components/nearby-digest";
import { api, getToken, when } from "@/lib/api";
import { DIGEST_TEMPLATE } from "@/lib/nearby-alerts";

type Row = { id: string; template?: string; body?: string; sentAt?: string; channel?: string };

/** Notifications as an Azantix identity activity list: a slim top bar and one row per alert, like Instagram's activity feed. */
export default function Inbox() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [authed, setAuthed] = useState<boolean | null>(null);

  useEffect(() => {
    const signedIn = !!getToken();
    setAuthed(signedIn);
    if (!signedIn) return;
    api<{ notifications: Row[] }>("/api/v1/notifications/my")
      .then((r) => setRows((r.notifications || []).filter((n) => n.channel === "inapp" && n.body)))
      .catch(() => setRows([]));
  }, []);

  return (
    <div className="-mx-4 -mt-6 w-auto max-w-2xl md:mx-auto">
      <div className="flex min-h-12 items-center gap-1 border-b border-line px-2">
        <Link href="/tickets" aria-label="Back to Profile" className="inline-flex size-11 items-center justify-center rounded-full hover:bg-input md:hidden">
          <ChevronLeft className="size-6" aria-hidden="true" />
        </Link>
        <h1 className="text-base font-semibold text-paper">Notifications</h1>
      </div>

      {authed === false ? (
        <div className="px-6 py-12 text-center">
          <span className="mx-auto flex size-16 items-center justify-center rounded-full border-2 border-paper" aria-hidden="true"><Bell className="size-7" /></span>
          <p className="mt-3 font-semibold text-paper">See your notifications</p>
          <p className="mt-1 text-sm text-muted">Sign in to see alerts from organisers you follow, your city and nearby alerts.</p>
          <Link href={"/login?next=" + encodeURIComponent("/account/notifications")} className="mt-4 inline-flex min-h-10 items-center justify-center rounded-lg bg-gold px-6 text-sm font-semibold text-ink">Sign in</Link>
        </div>
      ) : (
        <>
          <p className="px-4 pb-2 pt-3 text-sm text-muted">
            Alerts from organisers you follow, your city and <Link href="/account/nearby-alerts" className="font-semibold text-gold">nearby alerts</Link>.
          </p>
          {rows === null ? (
            <p className="px-4 py-6 text-sm text-muted">Loading…</p>
          ) : rows.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <span className="mx-auto flex size-16 items-center justify-center rounded-full border-2 border-paper" aria-hidden="true"><Bell className="size-7" /></span>
              <p className="mt-3 font-semibold text-paper">Nothing yet</p>
              <p className="mt-1 text-sm text-muted">When organisers you follow post or something happens near you, it shows up here.</p>
            </div>
          ) : (
            <ul className="divide-y divide-line" aria-label="Notifications">
              {rows.map((n) =>
                n.template === DIGEST_TEMPLATE ? (
                  <DigestCard key={n.id} body={n.body || ""} sentAt={n.sentAt} />
                ) : (
                  <li key={n.id} className="flex items-start gap-3 px-4 py-3 text-sm">
                    <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-gold p-0.5" aria-hidden="true">
                      <span className="flex size-full items-center justify-center rounded-full border-2 border-[var(--bg)] bg-input text-paper"><Bell className="size-4" /></span>
                    </span>
                    <div className="min-w-0 flex-1 pt-1">
                      <p className="whitespace-pre-line text-paper">{n.body}</p>
                      {n.sentAt ? <p className="mt-0.5 text-xs text-muted">{when(n.sentAt)}</p> : null}
                    </div>
                  </li>
                ),
              )}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
