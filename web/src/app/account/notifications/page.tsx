"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AtSign, Bell, UserCheck, UserPlus } from "lucide-react";
import { DigestCard } from "@/components/nearby-digest";
import { FollowActionButton, SocialAvatar } from "@/components/social-ui";
import { api, getToken, when } from "@/lib/api";
import { DIGEST_TEMPLATE } from "@/lib/nearby-alerts";
import { fetchSocialNotifications, type MentionNotification } from "@/lib/social-phases";
import {
  acceptFollowRequest,
  declineFollowRequest,
  fetchFollowNotifications,
  fetchFollowRequests,
  type FollowNotificationItem,
  type FollowRequestItem,
} from "@/lib/social";

type Row = { id: string; template?: string; body?: string; sentAt?: string; channel?: string };

export default function NotificationsPage() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [requests, setRequests] = useState<FollowRequestItem[] | null>(null);
  const [followers, setFollowers] = useState<FollowNotificationItem[] | null>(null);
  const [mentions, setMentions] = useState<MentionNotification[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [authed, setAuthed] = useState<boolean | null>(null);

  useEffect(() => {
    const signedIn = !!getToken();
    setAuthed(signedIn);
    if (!signedIn) return;
    api<{ notifications: Row[] }>("/api/v1/notifications/my")
      .then((r) => setRows((r.notifications || []).filter((n) => n.channel === "inapp" && n.body)))
      .catch(() => setRows([]));
    fetchFollowRequests()
      .then((r) => setRequests(r.requests || []))
      .catch(() => setRequests([]));
    fetchFollowNotifications()
      .then((r) => setFollowers(r.followers || []))
      .catch(() => setFollowers([]));
    fetchSocialNotifications()
      .then((r) => setMentions(r.mentions || []))
      .catch(() => setMentions([]));
  }, []);

  async function handleAccept(item: FollowRequestItem) {
    setBusyId(item.userId);
    try {
      const res = await acceptFollowRequest(item.userId);
      setRequests((prev) => (prev || []).filter((r) => r.userId !== item.userId));
      setFollowers((prev) => [
        {
          userId: item.userId,
          handle: item.handle,
          displayName: item.displayName,
          avatarUrl: item.avatarUrl,
          isPrivate: item.isPrivate,
          followStatus: item.followStatus,
          isFriend: res.isFriend,
          createdAt: new Date().toISOString(),
        },
        ...(prev || []).filter((f) => f.userId !== item.userId),
      ]);
    } catch {
      /* keep item visible */
    } finally {
      setBusyId(null);
    }
  }

  async function handleDecline(item: FollowRequestItem) {
    setBusyId(item.userId);
    try {
      await declineFollowRequest(item.userId);
      setRequests((prev) => (prev || []).filter((r) => r.userId !== item.userId));
    } catch {
      /* keep item visible */
    } finally {
      setBusyId(null);
    }
  }

  if (authed === false) {
    return (
      <div className="mx-auto max-w-lg space-y-4">
        <h1 className="font-display text-4xl">Notifications</h1>
        <p><Link href="/login?next=%2Faccount%2Fnotifications" className="font-semibold text-gold underline">Sign in</Link> to see your follow requests, new followers and alerts.</p>
      </div>
    );
  }

  const loading = rows === null || requests === null || followers === null;
  const hasAnything = (requests?.length ?? 0) > 0 || (followers?.length ?? 0) > 0 || mentions.length > 0 || (rows?.length ?? 0) > 0;

  return (
    <div className="mx-auto max-w-lg space-y-6">
      <header className="space-y-1">
        <p className="text-xs uppercase tracking-[0.2em] text-muted">Activity</p>
        <h1 className="font-display text-4xl">Notifications</h1>
        <p className="text-sm text-paper/75">
          Follow requests, new followers, organisers you follow and <Link href="/account/nearby-alerts" className="text-gold underline">nearby alerts</Link>.
        </p>
      </header>

      {requests && requests.length > 0 && (
        <section aria-labelledby="follow-requests-h" className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 id="follow-requests-h" className="flex items-center gap-2 text-sm font-semibold text-paper">
              <UserPlus className="size-4 text-gold" aria-hidden="true" />
              <span>Follow requests</span>
              <span className="rounded-full bg-gold px-2 py-0.5 text-[11px] font-bold text-ink">{requests.length}</span>
            </h2>
          </div>
          <ul className="space-y-2">
            {requests.map((req) => (
              <li key={req.userId} className="card flex items-center gap-3 p-3.5">
                <Link href={"/u/" + encodeURIComponent(req.handle)} className="flex min-w-0 flex-1 items-center gap-3">
                  <SocialAvatar name={req.displayName} src={req.avatarUrl} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-paper">{req.displayName}</p>
                    <p className="truncate text-xs text-muted">@{req.handle} wants to follow you</p>
                  </div>
                </Link>
                <div className="flex shrink-0 gap-1.5">
                  <button
                    type="button"
                    disabled={busyId === req.userId}
                    onClick={() => handleAccept(req)}
                    className="inline-flex min-h-9 items-center justify-center rounded-lg bg-gold px-3 text-xs font-semibold text-ink hover:bg-gold-hover disabled:opacity-60"
                  >
                    Accept
                  </button>
                  <button
                    type="button"
                    disabled={busyId === req.userId}
                    onClick={() => handleDecline(req)}
                    className="inline-flex min-h-9 items-center justify-center rounded-lg bg-[var(--surface)] px-3 text-xs font-semibold text-paper hover:opacity-90 disabled:opacity-60"
                  >
                    Decline
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {followers && followers.length > 0 && (
        <section aria-labelledby="new-followers-h" className="space-y-3">
          <h2 id="new-followers-h" className="flex items-center gap-2 text-sm font-semibold text-paper">
            <UserCheck className="size-4 text-gold" aria-hidden="true" />
            <span>Followers</span>
          </h2>
          <ul className="space-y-2">
            {followers.map((f) => (
              <li key={f.userId} className="card flex items-center gap-3 p-3.5">
                <Link href={"/u/" + encodeURIComponent(f.handle)} className="flex min-w-0 flex-1 items-center gap-3">
                  <SocialAvatar name={f.displayName} src={f.avatarUrl} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-paper">{f.displayName}</p>
                    <p className="truncate text-xs text-muted">
                      @{f.handle} started following you{f.createdAt ? " · " + when(f.createdAt) : ""}
                    </p>
                  </div>
                </Link>
                <FollowActionButton
                  handle={f.handle}
                  status={f.followStatus}
                  followsYou={true}
                  isFriend={f.isFriend}
                  returnPath="/account/notifications"
                  compact
                  onChanged={(rel) => {
                    setFollowers((prev) =>
                      (prev || []).map((item) =>
                        item.userId === f.userId
                          ? { ...item, followStatus: rel.followStatus, isFriend: rel.isFriend }
                          : item,
                      ),
                    );
                  }}
                />
              </li>
            ))}
          </ul>
        </section>
      )}

      {mentions.length > 0 && (
        <section aria-labelledby="mentions-h" className="space-y-3">
          <h2 id="mentions-h" className="flex items-center gap-2 text-sm font-semibold text-paper">
            <AtSign className="size-4 text-gold" aria-hidden="true" />
            <span>Mentions</span>
          </h2>
          <ul className="space-y-2">
            {mentions.map((m) => (
              <li key={m.id} className="card flex items-center gap-3 p-3.5">
                <Link href={"/u/" + encodeURIComponent(m.authorHandle)} className="flex min-w-0 flex-1 items-center gap-3">
                  <SocialAvatar name={m.authorName} src={m.authorAvatar} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-paper">{m.authorName}</p>
                    <p className="truncate text-xs text-muted">
                      @{m.authorHandle} tagged you{m.createdAt ? " · " + when(m.createdAt) : ""}
                    </p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="alerts-h" className="space-y-3">
        <h2 id="alerts-h" className="flex items-center gap-2 text-sm font-semibold text-paper">
          <Bell className="size-4 text-gold" aria-hidden="true" />
          <span>Updates</span>
        </h2>
        {loading ? (
          <p className="text-sm text-muted">Loading…</p>
        ) : !hasAnything ? (
          <p className="text-sm text-muted">Nothing yet. Search people in <Link href="/explore?view=people" className="text-gold underline">Explore</Link> to start connecting.</p>
        ) : (rows?.length ?? 0) === 0 ? (
          <p className="text-sm text-muted">No event updates yet.</p>
        ) : (
          <ul className="space-y-3">
            {rows!.map((n) =>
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
      </section>
    </div>
  );
}
