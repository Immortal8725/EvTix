"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowLeft, Lock, QrCode, Users } from "lucide-react";
import { Skeleton } from "@/components/states";
import { ConnectionsModal, FollowActionButton, ShareProfileModal, SocialAvatar } from "@/components/social-ui";
import { fetchPublicProfile, normalizeHandle, type SocialProfile } from "@/lib/social";

export default function PublicProfilePage() {
  const params = useParams<{ handle: string }>();
  const rawHandle = typeof params?.handle === "string" ? decodeURIComponent(params.handle) : "";
  const handle = normalizeHandle(rawHandle);

  const [profile, setProfile] = useState<SocialProfile | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [listMode, setListMode] = useState<"followers" | "following" | null>(null);

  useEffect(() => {
    if (!handle) {
      setNotFound(true);
      return;
    }
    let live = true;
    setProfile(null);
    setNotFound(false);
    fetchPublicProfile(handle)
      .then((p) => { if (live) setProfile(p); })
      .catch(() => { if (live) setNotFound(true); });
    return () => { live = false; };
  }, [handle]);

  if (notFound) {
    return (
      <div className="mx-auto max-w-md space-y-4 py-10 text-center">
        <h1 className="font-display text-3xl text-paper">Profile not found</h1>
        <p className="text-sm text-muted">We couldn&apos;t find @{handle || "that handle"} on Azantix.</p>
        <Link href="/explore?view=people" className="inline-flex min-h-10 items-center rounded-xl bg-gold px-5 text-sm font-semibold text-ink">
          Search people
        </Link>
      </div>
    );
  }

  if (!profile) {
    return <Skeleton lines={4} label="Loading profile…" />;
  }

  return (
    <div className="-mx-4 -mt-6 w-auto max-w-3xl md:mx-auto">
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <Link href="/explore?view=people" className="inline-flex items-center gap-1.5 text-sm font-semibold text-paper hover:text-gold">
          <ArrowLeft className="size-4" aria-hidden="true" />
          <span>@{profile.handle}</span>
        </Link>
        {profile.isPrivate && (
          <span className="inline-flex items-center gap-1 rounded-full bg-[var(--surface)] px-2.5 py-1 text-[11px] font-semibold text-muted">
            <Lock className="size-3 text-gold" aria-hidden="true" />
            Private
          </span>
        )}
      </div>

      <header className="px-4 pb-5 pt-4">
        <div className="flex items-center gap-5">
          <SocialAvatar name={profile.displayName} src={profile.avatarUrl} size="lg" />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h1 className="truncate text-lg font-semibold text-paper">{profile.displayName}</h1>
              {profile.isFriend && (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-gold/15 px-2.5 py-0.5 text-xs font-semibold text-gold">
                  <Users className="size-3" aria-hidden="true" />
                  Friends
                </span>
              )}
            </div>
            <p className="text-xs text-muted">@{profile.handle}</p>

            <div className="mt-3 flex gap-7 text-left">
              <button type="button" onClick={() => setListMode("followers")} className="text-left hover:opacity-80">
                <span className="block text-lg font-semibold text-paper">{profile.followerCount}</span>
                <span className="text-xs text-muted">{profile.followerCount === 1 ? "follower" : "followers"}</span>
              </button>
              <button type="button" onClick={() => setListMode("following")} className="text-left hover:opacity-80">
                <span className="block text-lg font-semibold text-paper">{profile.followingCount}</span>
                <span className="text-xs text-muted">following</span>
              </button>
              <div>
                <span className="block text-lg font-semibold text-paper">{profile.friendCount}</span>
                <span className="text-xs text-muted">{profile.friendCount === 1 ? "friend" : "friends"}</span>
              </div>
            </div>
          </div>
        </div>

        {profile.bio ? <p className="mt-3 whitespace-pre-line text-sm text-paper">{profile.bio}</p> : null}

        <div className="mt-4 flex gap-2">
          {profile.isSelf ? (
            <Link
              href="/tickets?edit=1"
              className="inline-flex min-h-10 flex-1 items-center justify-center rounded-lg bg-[var(--surface)] px-4 text-sm font-semibold text-paper hover:opacity-90"
            >
              Edit profile
            </Link>
          ) : (
            <FollowActionButton
              handle={profile.handle}
              status={profile.followStatus}
              followsYou={profile.followsYou}
              isFriend={profile.isFriend}
              isSelf={profile.isSelf}
              returnPath={"/u/" + encodeURIComponent(profile.handle)}
              onChanged={(rel) =>
                setProfile((prev) =>
                  prev
                    ? {
                        ...prev,
                        followStatus: rel.followStatus,
                        followsYou: rel.followsYou,
                        isFriend: rel.isFriend,
                        followerCount: rel.followerCount,
                        followingCount: rel.followingCount,
                        canViewDetails: !prev.isPrivate || prev.isSelf || rel.followStatus === "ACCEPTED",
                      }
                    : prev,
                )
              }
            />
          )}
          <button
            type="button"
            onClick={() => setShareOpen(true)}
            className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg bg-[var(--surface)] px-4 text-sm font-semibold text-paper hover:opacity-90"
          >
            <QrCode className="size-4 text-gold" aria-hidden="true" />
            <span>Share profile</span>
          </button>
        </div>
      </header>

      <div className="border-t border-line px-4 py-8">
        {!profile.canViewDetails ? (
          <div className="mx-auto max-w-xs rounded-2xl border border-line bg-[var(--card-bg)] p-6 text-center">
            <Lock className="mx-auto size-7 text-gold" aria-hidden="true" />
            <h2 className="mt-3 text-base font-semibold text-paper">This account is private</h2>
            <p className="mt-1 text-xs text-muted">
              {profile.followStatus === "PENDING"
                ? `Your follow request to @${profile.handle} is pending approval.`
                : `Follow @${profile.handle} to connect as friends and see their followers.`}
            </p>
          </div>
        ) : (
          <div className="mx-auto max-w-sm rounded-2xl border border-line bg-[var(--card-bg)] p-6 text-center">
            <Users className="mx-auto size-7 text-gold" aria-hidden="true" />
            <h2 className="mt-3 text-base font-semibold text-paper">
              {profile.isFriend
                ? `You and ${profile.displayName} are friends`
                : profile.isSelf
                  ? "Your public Azantix profile"
                  : `Connected on Azantix`}
            </h2>
            <p className="mt-1 text-xs text-muted">
              {profile.isFriend
                ? "When you both opt in to Friends going, you'll see each other on upcoming events."
                : "Mutual followers automatically become friends on Azantix."}
            </p>
            <Link
              href="/explore"
              className="mt-4 inline-flex min-h-9 items-center rounded-lg bg-gold px-4 text-xs font-semibold text-ink hover:bg-gold-hover"
            >
              Explore events
            </Link>
          </div>
        )}
      </div>

      <ShareProfileModal
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        handle={profile.handle}
        displayName={profile.displayName}
        avatarUrl={profile.avatarUrl}
      />

      <ConnectionsModal
        open={listMode !== null}
        mode={listMode || "followers"}
        handle={profile.handle}
        onClose={() => setListMode(null)}
      />
    </div>
  );
}
