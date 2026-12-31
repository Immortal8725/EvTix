"use client";

import { InfiniteList } from "@/components/infinite-list";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Check, Copy, Lock, QrCode, Search, Share2, UserCheck, UserPlus, Users, X } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { getToken, safeNext } from "@/lib/api";
import { nativeShare, whatsAppHref } from "@/lib/share";
import { takePickedFile } from "@/lib/photo-picker";
import {
  compressAvatarFile,
  fetchFollowers,
  fetchFollowing,
  followButtonLabel,
  followUser,
  normalizeHandle,
  publicProfileUrl,
  searchPeople,
  unfollowUser,
  updateMyProfile,
  validateHandleInput,
  type ConnectionList,
  type FollowRelationship,
  type FollowStatus,
  type SocialProfile,
} from "@/lib/social";

export function SocialAvatar({
  name,
  src,
  size = "md",
}: {
  name: string;
  src?: string | null;
  size?: "sm" | "md" | "lg";
}) {
  const [broken, setBroken] = useState(false);
  const dim = size === "lg" ? "size-20 text-2xl" : size === "sm" ? "size-10 text-sm" : "size-12 text-base";
  const initial = (name || "A").trim().charAt(0).toUpperCase() || "A";

  return (
    <span className={"flex shrink-0 items-center justify-center rounded-full bg-gold p-0.5 " + dim} aria-hidden="true">
      <span className="flex size-full items-center justify-center overflow-hidden rounded-full border-2 border-[var(--bg)] bg-input font-semibold text-paper">
        {src && !broken ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src} alt="" className="size-full object-cover" onError={() => setBroken(true)} />
        ) : (
          initial
        )}
      </span>
    </span>
  );
}

export function FollowActionButton({
  handle,
  status,
  followsYou,
  isFriend,
  isSelf,
  returnPath,
  compact = false,
  onChanged,
}: {
  handle: string;
  status: FollowStatus;
  followsYou: boolean;
  isFriend: boolean;
  isSelf?: boolean;
  returnPath?: string;
  compact?: boolean;
  onChanged?: (rel: FollowRelationship) => void;
}) {
  const [curStatus, setCurStatus] = useState<FollowStatus>(status);
  const [curFollowsYou, setCurFollowsYou] = useState(followsYou);
  const [curFriend, setCurFriend] = useState(isFriend);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setCurStatus(status);
    setCurFollowsYou(followsYou);
    setCurFriend(isFriend);
  }, [status, followsYou, isFriend]);

  if (isSelf) return null;

  const signedIn = typeof window !== "undefined" && !!getToken();
  const active = curStatus === "ACCEPTED" || curStatus === "PENDING";
  const label = followButtonLabel(curStatus, curFollowsYou, curFriend);
  const baseCls = compact
    ? "inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-opacity disabled:opacity-60"
    : "inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-lg px-4 text-sm font-semibold transition-opacity disabled:opacity-60";
  const toneCls = active
    ? "border border-line bg-[var(--surface)] text-paper hover:opacity-90"
    : "bg-action text-action-fg hover:bg-action-hover";

  if (!signedIn) {
    const next = safeNext(returnPath || "/u/" + encodeURIComponent(handle));
    return (
      <Link href={"/login?next=" + encodeURIComponent(next) + "&reason=follow"} className={baseCls + " " + toneCls}>
        <UserPlus className="size-3.5" aria-hidden="true" />
        <span>Follow</span>
      </Link>
    );
  }

  async function toggle() {
    setBusy(true);
    try {
      const rel = active ? await unfollowUser(handle) : await followUser(handle);
      setCurStatus(rel.followStatus);
      setCurFollowsYou(rel.followsYou);
      setCurFriend(rel.isFriend);
      onChanged?.(rel);
    } catch {
      /* keep current state */
    } finally {
      setBusy(false);
    }
  }

  return (
    <button type="button" disabled={busy} onClick={toggle} aria-pressed={active} className={baseCls + " " + toneCls}>
      {curFriend ? (
        <Users className="size-3.5 text-gold" aria-hidden="true" />
      ) : curStatus === "ACCEPTED" ? (
        <UserCheck className="size-3.5" aria-hidden="true" />
      ) : curStatus === "NONE" ? (
        <UserPlus className="size-3.5" aria-hidden="true" />
      ) : null}
      <span>{label}</span>
    </button>
  );
}

/** Share profile modal with copyable link, WhatsApp share, and crisp SVG QR code for in-person event scanning. */
export function ShareProfileModal({
  open,
  onClose,
  handle,
  displayName,
  avatarUrl,
}: {
  open: boolean;
  onClose: () => void;
  handle: string;
  displayName: string;
  avatarUrl?: string | null;
}) {
  const [copied, setCopied] = useState(false);

  if (!open) return null;
  const clean = normalizeHandle(handle);
  const url = publicProfileUrl(clean);
  const shareText = `Connect with ${displayName} (@${clean}) on Azantix:
${url}`;

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      /* clipboard unavailable */
    }
  }

  async function shareNative() {
    try {
      const r = await nativeShare({ title: `${displayName} (@${clean}) on Azantix`, text: `Follow @${clean} on Azantix`, url });
      if (r === "copied") {
        setCopied(true);
        setTimeout(() => setCopied(false), 2200);
      }
    } catch {
      /* cancelled */
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-profile-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-4 sm:items-center"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-2xl border border-line bg-[var(--card-bg)] p-5 text-paper shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <QrCode className="size-4 text-gold" aria-hidden="true" />
            <h2 id="share-profile-title" className="text-base font-semibold">Share profile</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="inline-flex size-9 items-center justify-center rounded-full bg-[var(--surface)] text-paper hover:opacity-80"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-4 flex flex-col items-center rounded-2xl border border-gold/30 bg-[var(--surface)] p-5 text-center">
          <SocialAvatar name={displayName} src={avatarUrl} size="md" />
          <p className="mt-2 text-base font-semibold text-paper">{displayName}</p>
          <p className="text-xs font-medium text-gold">@{clean}</p>
          <div className="mt-4 rounded-2xl bg-white p-3.5 shadow-md">
            <QRCodeSVG value={url} size={176} bgColor="#ffffff" fgColor="#14110d" level="M" />
          </div>
          <p className="mt-3 text-xs text-muted">Scan at an event to follow @{clean} on Azantix</p>
          <p className="mt-1 break-all font-mono text-[11px] text-paper/80">{url}</p>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={copyLink}
            className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl bg-[var(--surface)] px-3 text-sm font-semibold text-paper hover:opacity-90"
          >
            {copied ? <Check className="size-4 text-success" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
            <span>{copied ? "Link copied" : "Copy link"}</span>
          </button>
          <a
            href={whatsAppHref(shareText)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl bg-[#25d366] px-3 text-sm font-semibold text-[#0c0b09] hover:opacity-90"
          >
            <span>WhatsApp</span>
          </a>
        </div>
        <button
          type="button"
          onClick={shareNative}
          className="mt-2 inline-flex min-h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-action px-4 text-sm font-semibold text-action-fg hover:bg-action-hover"
        >
          <Share2 className="size-4" aria-hidden="true" />
          <span>Share link</span>
        </button>
      </div>
    </div>
  );
}

/** Edit profile modal on /tickets so users can manage @handle, display name, bio, synced photo, and Private account toggle. */
export function EditProfileModal({
  open,
  onClose,
  profile,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  profile: SocialProfile;
  onSaved: (next: SocialProfile) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [handle, setHandle] = useState(profile.handle);
  const [bio, setBio] = useState(profile.bio || "");
  const [hometown, setHometown] = useState(profile.hometown || "");
  const [workTitle, setWorkTitle] = useState(profile.workTitle || "");
  const [avatarUrl, setAvatarUrl] = useState<string | null>(profile.avatarUrl ?? null);
  const [clearAvatar, setClearAvatar] = useState(false);
  const [isPrivate, setIsPrivate] = useState(profile.isPrivate);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setDisplayName(profile.displayName);
    setHandle(profile.handle);
    setBio(profile.bio || "");
    setHometown(profile.hometown || "");
    setWorkTitle(profile.workTitle || "");
    setAvatarUrl(profile.avatarUrl ?? null);
    setClearAvatar(false);
    setIsPrivate(profile.isPrivate);
    setError("");
  }, [open, profile]);

  if (!open) return null;

  async function pickPhoto(file?: File) {
    if (!file) return;
    setError("");
    try {
      const dataUrl = await compressAvatarFile(file);
      setAvatarUrl(dataUrl);
      setClearAvatar(false);
    } catch (e) {
      setError((e as Error).message || "Could not use that image.");
    }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const handleErr = validateHandleInput(handle);
    if (handleErr) return setError(handleErr);
    if (!displayName.trim()) return setError("Please enter a display name.");
    setSaving(true);
    try {
      const updated = await updateMyProfile({
        handle: normalizeHandle(handle),
        displayName: displayName.trim(),
        bio: bio.trim(),
        hometown: hometown.trim(),
        workTitle: workTitle.trim(),
        avatarUrl: clearAvatar ? null : avatarUrl,
        clearAvatar,
        isPrivate,
      });
      onSaved(updated);
      onClose();
    } catch (err) {
      setError((err as Error).message || "Could not save your profile right now.");
    } finally {
      setSaving(false);
    }
  }

  const previewHandle = normalizeHandle(handle) || "yourhandle";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-profile-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-4 sm:items-center"
      onClick={onClose}
    >
      <form
        onSubmit={save}
        className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl border border-line bg-[var(--card-bg)] p-5 text-paper shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 id="edit-profile-title" className="text-base font-semibold">Edit profile</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="inline-flex size-9 items-center justify-center rounded-full bg-[var(--surface)] text-paper hover:opacity-80"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-4 flex items-center gap-4">
          <SocialAvatar name={displayName || previewHandle} src={clearAvatar ? null : avatarUrl} size="lg" />
          <div className="space-y-2">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="inline-flex min-h-9 items-center rounded-lg bg-[var(--surface)] px-3 text-xs font-semibold text-paper hover:opacity-90"
              >
                Change photo
              </button>
              {avatarUrl && !clearAvatar && (
                <button
                  type="button"
                  onClick={() => { setAvatarUrl(null); setClearAvatar(true); }}
                  className="inline-flex min-h-9 items-center rounded-lg border border-line px-3 text-xs font-semibold text-muted hover:text-paper"
                >
                  Remove
                </button>
              )}
            </div>
            <p className="text-[11px] text-muted">Synced to your Azantix profile across devices.</p>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={(e) => {
                void pickPhoto(takePickedFile(e.target));
              }}
            />
          </div>
        </div>

        <div className="mt-4 space-y-3">
          <label className="block">
            <span className="text-xs font-semibold text-muted">Display name</span>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              maxLength={80}
              required
              className="mt-1 min-h-11 w-full rounded-xl border border-line bg-input px-3 text-sm text-paper focus:border-gold focus:outline-none"
            />
          </label>

          <label className="block">
            <span className="text-xs font-semibold text-muted">Handle</span>
            <div className="focus-shell mt-1 flex min-h-11 items-center rounded-xl border border-line bg-input px-3 focus-within:border-gold">
              <span className="text-sm font-semibold text-gold">@</span>
              <input
                type="text"
                value={handle}
                onChange={(e) => setHandle(e.target.value.replace(/^@+/, "").toLowerCase())}
                maxLength={30}
                required
                autoCapitalize="none"
                autoCorrect="off"
                className="min-h-11 w-full bg-transparent pl-1 text-sm text-paper focus:outline-none"
              />
            </div>
            <span className="mt-1 block text-[11px] text-muted">azantix.co.za/u/{previewHandle}</span>
          </label>

          <label className="block">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-muted">Bio</span>
              <span className="text-[11px] text-muted">{bio.length}/200</span>
            </div>
            <textarea
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              maxLength={200}
              rows={3}
              placeholder="Amapiano, Pretoria nights, tech & live gigs"
              className="mt-1 w-full rounded-xl border border-line bg-input p-3 text-sm text-paper placeholder:text-muted focus:border-gold focus:outline-none"
            />
          </label>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs font-semibold text-muted">Hometown / City</span>
              <input
                type="text"
                maxLength={100}
                value={hometown}
                onChange={(e) => setHometown(e.target.value)}
                placeholder="e.g. Pretoria, South Africa"
                className="mt-1 min-h-11 w-full rounded-xl border border-line bg-input px-3 text-sm text-paper focus:border-gold focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-muted">Work / Role</span>
              <input
                type="text"
                maxLength={120}
                value={workTitle}
                onChange={(e) => setWorkTitle(e.target.value)}
                placeholder="e.g. Organiser at Azantix"
                className="mt-1 min-h-11 w-full rounded-xl border border-line bg-input px-3 text-sm text-paper focus:border-gold focus:outline-none"
              />
            </label>
          </div>

          <label className="flex cursor-pointer items-start justify-between gap-3 rounded-xl border border-line bg-[var(--surface)] p-3">
            <div>
              <span className="flex items-center gap-1.5 text-sm font-semibold text-paper">
                <Lock className="size-3.5 text-gold" aria-hidden="true" />
                Private account
              </span>
              <span className="mt-0.5 block text-xs text-muted">
                New followers must be approved before they can follow you or view your connections.
              </span>
            </div>
            <input
              type="checkbox"
              checked={isPrivate}
              onChange={(e) => setIsPrivate(e.target.checked)}
              className="mt-1 size-5 accent-[var(--gold)]"
            />
          </label>
        </div>

        {error && (
          <p role="alert" className="mt-3 rounded-xl border border-danger/40 bg-danger/10 px-3 py-2 text-xs text-danger">
            {error}
          </p>
        )}

        <div className="mt-5 flex gap-2">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-10 flex-1 items-center justify-center rounded-xl bg-[var(--surface)] px-4 text-sm font-semibold text-paper"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex min-h-10 flex-1 items-center justify-center rounded-xl bg-action px-4 text-sm font-semibold text-action-fg hover:bg-action-hover disabled:opacity-60"
          >
            {saving ? "Saving…" : "Save profile"}
          </button>
        </div>
      </form>
    </div>
  );
}

/** People search panel inside /explore so users can search by name or @handle and follow right from results. */
export function PeopleSearchPanel({ initialQuery = "" }: { initialQuery?: string }) {
  const [query, setQuery] = useState(initialQuery);
  const [people, setPeople] = useState<SocialProfile[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let live = true;
    const timer = setTimeout(() => {
      setError("");
      searchPeople(query, 30, true)
        .then((res) => { if (live) setPeople(res.people || []); })
        .catch(() => { if (live) { setPeople([]); setError("Could not search people right now."); } });
    }, 180);
    return () => { live = false; clearTimeout(timer); };
  }, [query]);

  return (
    <div className="px-4 pb-6">
      <label className="focus-shell flex min-h-11 items-center gap-2 rounded-xl bg-input px-3 text-muted focus-within:ring-2 focus-within:ring-gold">
        <Search className="size-4 shrink-0" aria-hidden="true" />
        <span className="sr-only">Search people by name or handle</span>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search people by name or @handle"
          maxLength={80}
          className="min-h-11 w-full bg-transparent text-base text-paper placeholder:text-muted focus:outline-none"
        />
      </label>

      {error && <p role="alert" className="mt-3 text-xs text-danger">{error}</p>}

      {people === null ? (
        <p className="py-8 text-center text-sm text-muted">Searching people…</p>
      ) : people.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted">
          {query.trim() ? `No people match "${query.trim()}".` : "No member profiles yet."}
        </p>
      ) : (
        <ul className="mt-3 divide-y divide-line" aria-label="People">
          <InfiniteList as="li" resetKey={query}>
            {people.map((person) => (
            <li key={person.userId} className="flex items-center gap-3 py-3">
              <Link href={"/u/" + encodeURIComponent(person.handle)} className="flex min-w-0 flex-1 items-center gap-3">
                <SocialAvatar name={person.displayName} src={person.avatarUrl} size="md" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-sm font-semibold text-paper">{person.displayName}</span>
                    {person.isPrivate && <Lock className="size-3 shrink-0 text-muted" aria-label="Private account" />}
                    {person.isFriend && (
                      <span className="shrink-0 rounded-full bg-gold/15 px-2 py-0.5 text-[10px] font-semibold text-gold">
                        Friends
                      </span>
                    )}
                  </div>
                  <p className="truncate text-xs text-muted">
                    @{person.handle} · {person.followerCount} {person.followerCount === 1 ? "follower" : "followers"}
                  </p>
                  {person.bio ? <p className="mt-0.5 truncate text-xs text-paper/80">{person.bio}</p> : null}
                </div>
              </Link>
              <FollowActionButton
                handle={person.handle}
                status={person.followStatus}
                followsYou={person.followsYou}
                isFriend={person.isFriend}
                isSelf={person.isSelf}
                returnPath="/explore?view=people"
                compact
                onChanged={(rel) => {
                  setPeople((prev) =>
                    (prev || []).map((p) =>
                      p.handle === person.handle
                        ? { ...p, followStatus: rel.followStatus, followsYou: rel.followsYou, isFriend: rel.isFriend, followerCount: rel.followerCount }
                        : p,
                    ),
                  );
                }}
              />
            </li>
          ))}
          </InfiniteList>
        </ul>
      )}
    </div>
  );
}

/** Followers / Following modal list for public profiles and own profile. */
export function ConnectionsModal({
  open,
  mode,
  handle,
  onClose,
}: {
  open: boolean;
  mode: "followers" | "following";
  handle: string;
  onClose: () => void;
}) {
  const [data, setData] = useState<ConnectionList | null>(null);

  useEffect(() => {
    if (!open || !handle) return;
    let live = true;
    setData(null);
    const req = mode === "followers" ? fetchFollowers(handle) : fetchFollowing(handle);
    req.then((res) => { if (live) setData(res); }).catch(() => { if (live) setData({ privateAccount: false, users: [], total: 0 }); });
    return () => { live = false; };
  }, [open, mode, handle]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="connections-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-4 sm:items-center"
      onClick={onClose}
    >
      <div
        className="max-h-[80vh] w-full max-w-md overflow-y-auto rounded-2xl border border-line bg-[var(--card-bg)] p-5 text-paper shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-line pb-3">
          <h2 id="connections-title" className="text-base font-semibold capitalize">{mode}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="inline-flex size-9 items-center justify-center rounded-full bg-[var(--surface)] text-paper"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        {data === null ? (
          <p className="py-8 text-center text-sm text-muted">Loading…</p>
        ) : data.privateAccount ? (
          <div className="py-8 text-center">
            <Lock className="mx-auto size-6 text-gold" aria-hidden="true" />
            <p className="mt-2 text-sm font-semibold">This account is private</p>
            <p className="mt-1 text-xs text-muted">Follow @{handle} to see their {mode}.</p>
          </div>
        ) : data.users.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted">Nobody here yet.</p>
        ) : (
          <ul className="divide-y divide-line">
            <InfiniteList as="li">
              {data.users.map((u) => (
              <li key={u.userId} className="flex items-center gap-3 py-3">
                <Link href={"/u/" + encodeURIComponent(u.handle)} onClick={onClose} className="flex min-w-0 flex-1 items-center gap-3">
                  <SocialAvatar name={u.displayName} src={u.avatarUrl} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-paper">{u.displayName}</p>
                    <p className="truncate text-xs text-muted">@{u.handle}</p>
                  </div>
                </Link>
                <FollowActionButton
                  handle={u.handle}
                  status={u.followStatus}
                  followsYou={u.followsYou}
                  isFriend={u.isFriend}
                  isSelf={u.isSelf}
                  compact
                />
              </li>
            ))}
            </InfiniteList>
          </ul>
        )}
      </div>
    </div>
  );
}
