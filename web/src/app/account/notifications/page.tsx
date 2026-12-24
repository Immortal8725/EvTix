"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AtSign, Bell, ChevronLeft, UserCheck, UserPlus } from "lucide-react";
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

/** Notifications as an Azantix identity activity list: a slim top bar and one row per alert, like Instagram's activity feed. */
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

  const loading = rows === null || requests === null || followers === null;
  const hasAnything = (requests?.length ?? 0) > 0 || (followers?.length ?? 0) > 0 || mentions.length > 0 || (rows?.length ?? 0) > 0;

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
          <p className="mt-1 text-sm text-muted">Sign in to see your follow requests, new followers and alerts from organisers you follow, your city and nearby alerts.</p>
          <Link href={"/login?next=" + encodeURIComponent("/account/notifications")} className="mt-4 inline-flex min-h-10 items-center justify-center rounded-lg bg-gold px-6 text-sm font-semibold text-ink">Sign in</Link>
        </div>
      ) : (
        <>
          <p className="px-4 pb-2 pt-3 text-sm text-muted">
            Follow requests, new followers, organisers you follow and <Link href="/account/nearby-alerts" className="font-semibold text-gold">nearby alerts</Link>.
          </p>

          {requests && requests.length > 0 && (
            <section aria-labelledby="follow-requests-h" className="border-t border-line">
              <h2 id="follow-requests-h" className="flex items-center gap-2 px-4 pb-1 pt-3 text-sm font-semibold text-paper">
                <UserPlus className="size-4 text-gold" aria-hidden="true" />
                <span>Follow requests</span>
                <span className="rounded-full bg-gold px-2 py-0.5 text-[11px] font-bold text-ink">{requests.length}</span>
              </h2>
              <ul className="divide-y divide-line" aria-label="Follow requests">
                {requests.map((req) => (
                  <li key={req.userId} className="flex items-center gap-3 px-4 py-3">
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
                        className="inline-flex min-h-9 items-center justify-center rounded-lg bg-input px-3 text-xs font-semibold text-paper hover:opacity-90 disabled:opacity-60"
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
            <section aria-labelledby="new-followers-h" className="border-t border-line">
              <h2 id="new-followers-h" className="flex items-center gap-2 px-4 pb-1 pt-3 text-sm font-semibold text-paper">
                <UserCheck className="size-4 text-gold" aria-hidden="true" />
                <span>Followers</span>
              </h2>
              <ul className="divide-y divide-line" aria-label="Followers">
                {followers.map((f) => (
                  <li key={f.userId} className="flex items-center gap-3 px-4 py-3">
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
            <section aria-labelledby="mentions-h" className="border-t border-line">
              <h2 id="mentions-h" className="flex items-center gap-2 px-4 pb-1 pt-3 text-sm font-semibold text-paper">
                <AtSign className="size-4 text-gold" aria-hidden="true" />
                <span>Mentions</span>
              </h2>
              <ul className="divide-y divide-line" aria-label="Mentions">
                {mentions.map((m) => (
                  <li key={m.id} className="flex items-center gap-3 px-4 py-3">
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

          <section aria-labelledby="alerts-h" className={hasAnything && ((requests?.length ?? 0) > 0 || (followers?.length ?? 0) > 0 || mentions.length > 0) ? "border-t border-line" : ""}>
            <h2 id="alerts-h" className="flex items-center gap-2 px-4 pb-1 pt-3 text-sm font-semibold text-paper">
              <Bell className="size-4 text-gold" aria-hidden="true" />
              <span>Updates</span>
            </h2>
            {loading ? (
              <p className="px-4 py-6 text-sm text-muted">Loading…</p>
            ) : !hasAnything ? (
              <div className="px-6 py-12 text-center">
                <span className="mx-auto flex size-16 items-center justify-center rounded-full border-2 border-paper" aria-hidden="true"><Bell className="size-7" /></span>
                <p className="mt-3 font-semibold text-paper">Nothing yet</p>
                <p className="mt-1 text-sm text-muted">When organisers you follow post or something happens near you, it shows up here. Search people in <Link href="/explore?view=people" className="font-semibold text-gold">Explore</Link> to start connecting.</p>
              </div>
            ) : (rows?.length ?? 0) === 0 ? (
              <p className="px-4 py-4 text-sm text-muted">No event updates yet.</p>
            ) : (
              <ul className="divide-y divide-line" aria-label="Notifications">
                {rows!.map((n) =>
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
          </section>
        </>
      )}
    </div>
  );
}
