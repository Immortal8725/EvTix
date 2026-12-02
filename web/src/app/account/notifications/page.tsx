"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { DigestCard } from "@/components/nearby-digest";
import { api, getToken, when } from "@/lib/api";
import { DIGEST_TEMPLATE } from "@/lib/nearby-alerts";

type Row = { id: string; template?: string; body?: string; sentAt?: string; channel?: string };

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

  if (authed === false) {
    return (
      <div className="mx-auto max-w-lg space-y-4">
        <h1 className="font-display text-4xl">Inbox</h1>
        <p><Link href="/login" className="font-semibold text-gold underline">Sign in</Link> to see your messages.</p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-lg space-y-5">
      <p className="text-xs uppercase tracking-[0.2em] text-muted">Messages</p>
      <h1 className="font-display text-4xl">Inbox</h1>
      <p className="text-sm text-paper/75">
        Alerts from organisers you follow, your city and <Link href="/account/nearby-alerts" className="text-gold underline">nearby alerts</Link>.
      </p>
      {rows === null ? (
        <p>Loading…</p>
      ) : rows.length === 0 ? (
        <p className="text-muted">Nothing yet.</p>
      ) : (
        <ul className="space-y-3">
          {rows.map((n) =>
            n.template === DIGEST_TEMPLATE ? (
              <DigestCard key={n.id} body={n.body || ""} sentAt={n.sentAt} />
            ) : (
              <li key={n.id} className="card p-4 text-sm">
                <p className="whitespace-pre-line">{n.body}</p>
                {n.sentAt ? <p className="mt-1 text-xs text-muted">{when(n.sentAt)}</p> : null}
              </li>
            ),
          )}
        </ul>
      )}
    </div>
  );
}
