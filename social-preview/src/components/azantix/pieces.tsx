import { Link } from "@tanstack/react-router";
import {
  Bookmark,
  Building2,
  CalendarDays,
  Heart,
  Megaphone,
  MessageCircle,
  Music,
  ScanLine,
  Share2,
  Shield,
  Store,
  Users,
  Wrench,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import type { EventItem } from "@/lib/azantix/data";
import { artistBy, venueBy } from "@/lib/azantix/data";
import { zar } from "@/lib/azantix/money";
import type { BadgeKind } from "@/lib/azantix/store";
import { useAz } from "@/lib/azantix/store";

const EMPTY_COMMENTS: string[] = [];

const BADGES: Record<BadgeKind, { label: string; icon: typeof Music; className: string }> = {
  artist: { label: "Verified artist", icon: Music, className: "rounded-full bg-gold text-ink" },
  venue: { label: "Verified venue", icon: Building2, className: "rounded-md border border-gold text-gold" },
  society: { label: "Verified society", icon: Users, className: "rounded-full border border-gold-2 text-gold-2" },
  affiliate: { label: "Verified affiliate", icon: Megaphone, className: "rounded-sm bg-raised text-gold" },
  organizer: { label: "Verified organiser", icon: CalendarDays, className: "rounded-lg bg-gold text-ink" },
  crew: { label: "Verified crew", icon: Wrench, className: "rounded-full border-2 border-gold text-gold" },
  vendor: { label: "Verified vendor", icon: Store, className: "rounded-xl border border-gold bg-ink text-gold" },
  scanner: { label: "Verified gate", icon: ScanLine, className: "rounded-none border border-fg text-fg" },
  superadmin: { label: "Verified desk", icon: Shield, className: "rounded-full bg-fg text-ink" },
};

export function VerifiedBadge({ kind, compact = false }: { kind: BadgeKind; compact?: boolean }) {
  const badge = BADGES[kind];
  const Icon = badge.icon;
  return (
    <span className={`inline-flex items-center gap-1 font-sans text-xs font-semibold ${badge.className} ${compact ? "size-5 justify-center" : "min-h-6 px-2"}`} title={badge.label}>
      <Icon className={compact ? "size-3" : "size-3.5"} aria-hidden="true" />
      {compact ? <span className="sr-only">{badge.label}</span> : badge.label}
    </span>
  );
}

export function FollowButton({ followKey, name }: { followKey: string; name: string }) {
  const following = useAz((s) => !!s.follows[followKey]);
  const toggle = useAz((s) => s.toggleFollow);
  return (
    <button
      type="button"
      aria-pressed={following}
      onClick={() => toggle(followKey)}
      className={`min-h-11 shrink-0 rounded-full px-4 text-sm font-semibold ${
        following ? "border border-line bg-raised text-fg" : "bg-gold text-ink"
      }`}
    >
      {following ? "Following" : "Follow"}
      <span className="sr-only"> {name}</span>
    </button>
  );
}

export function Attendance({ event }: { event: EventItem }) {
  const going = useAz((s) => !!s.going[event.slug]);
  const interested = useAz((s) => !!s.interested[event.slug]);
  const toggleGoing = useAz((s) => s.toggleGoing);
  const toggleInterested = useAz((s) => s.toggleInterested);
  const goingCount = event.going + (going ? 1 : 0);
  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <button
          type="button"
          aria-pressed={interested}
          onClick={() => toggleInterested(event.slug)}
          className={`min-h-11 flex-1 rounded-full border text-sm font-semibold ${
            interested ? "border-gold text-gold" : "border-line text-fg"
          }`}
        >
          Interested
        </button>
        <button
          type="button"
          aria-pressed={going}
          onClick={() => toggleGoing(event.slug)}
          className={`min-h-11 flex-1 rounded-full text-sm font-semibold ${
            going ? "bg-gold text-ink" : "border border-line text-fg"
          }`}
        >
          Going
        </button>
      </div>
      <p className="text-sm text-muted">
        {goingCount.toLocaleString("en-ZA")} going
        {event.friends.length > 0 ? ` · ${event.friends.slice(0, 2).join(", ")} and others` : ""}
      </p>
    </div>
  );
}

export function EventPost({ event }: { event: EventItem }) {
  const artist = artistBy(event.artistSlug);
  const venue = venueBy(event.venueSlug);
  const liked = useAz((s) => !!s.likes[event.slug]);
  const saved = useAz((s) => !!s.saved[event.slug]);
  const toggleLike = useAz((s) => s.toggleLike);
  const toggleSaved = useAz((s) => s.toggleSaved);
  const comments = useAz((s) => s.comments[event.slug] ?? EMPTY_COMMENTS);
  const addComment = useAz((s) => s.addComment);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  if (!artist || !venue) return null;

  async function share() {
    const url = `${window.location.origin}/events/${event.slug}`;
    if (navigator.share) {
      await navigator.share({ title: event.title, url }).catch(() => undefined);
      return;
    }
    await navigator.clipboard.writeText(url);
    toast.success("Link copied");
  }

  return (
    <article className="border-b border-line pb-4">
      <header className="flex items-center gap-3 px-4 py-3">
        <Link to="/artists/$slug" params={{ slug: artist.slug }} className="shrink-0">
          <img src={artist.photo} alt="" className="size-11 rounded-full object-cover" />
        </Link>
        <div className="min-w-0 flex-1">
          <Link to="/artists/$slug" params={{ slug: artist.slug }} className="inline-flex min-w-0 items-center gap-1 truncate font-semibold">
            <span className="truncate">{artist.name}</span>
            {artist.verified && <VerifiedBadge kind="artist" compact />}
          </Link>
          <p className="flex min-w-0 items-center gap-1 truncate text-sm text-muted">
            <span className="truncate">{venue.name}</span>
            {venue.verified && <VerifiedBadge kind="venue" compact />}
            <span className="truncate">· {event.city}</span>
          </p>
        </div>
        <FollowButton followKey={`artist:${artist.slug}`} name={artist.name} />
      </header>
      <Link to="/events/$slug" params={{ slug: event.slug }} className="block">
        <div className="post-frame overflow-hidden bg-raised">
          <img src={event.image} alt={`${event.title} in ${event.city}`} className="h-full w-full object-cover" />
        </div>
      </Link>
      <div className="flex items-center gap-1 px-2 pt-2">
        <button
          type="button"
          aria-pressed={liked}
          aria-label={liked ? "Unlike" : "Like"}
          onClick={() => toggleLike(event.slug)}
          className="inline-flex size-11 items-center justify-center"
        >
          <Heart className={`size-6 ${liked ? "fill-gold text-gold" : ""}`} />
        </button>
        <button
          type="button"
          aria-expanded={open}
          aria-label="Comments"
          onClick={() => setOpen((v) => !v)}
          className="inline-flex size-11 items-center justify-center"
        >
          <MessageCircle className="size-6" />
        </button>
        <button type="button" aria-label={`Share ${event.title}`} onClick={() => void share()} className="inline-flex size-11 items-center justify-center">
          <Share2 className="size-6" />
        </button>
        <button
          type="button"
          aria-pressed={saved}
          aria-label={saved ? "Unsave" : "Save"}
          onClick={() => toggleSaved(event.slug)}
          className="ml-auto inline-flex size-11 items-center justify-center"
        >
          <Bookmark className={`size-6 ${saved ? "fill-fg" : ""}`} />
        </button>
      </div>
      <div className="space-y-3 px-4">
        <p className="text-sm font-semibold">{(event.likes + (liked ? 1 : 0)).toLocaleString("en-ZA")} likes</p>
        <Attendance event={event} />
        <p className="text-sm">
          <span className="font-semibold">{artist.name}</span> {event.caption}
        </p>
        <Link to="/events/$slug" params={{ slug: event.slug }} className="inline-block text-sm font-semibold text-gold">
          {event.price === 0 ? "Free entry" : `Tickets from ${zar(event.price)}`}
        </Link>
        {open && (
          <form
            className="space-y-2"
            onSubmit={(e) => {
              e.preventDefault();
              const text = draft.trim();
              if (!text) return;
              addComment(event.slug, text);
              setDraft("");
            }}
          >
            <ul className="space-y-1 text-sm text-muted">
              {comments.map((c, i) => (
                <li key={`${event.slug}-${i}`}>
                  <span className="font-semibold text-fg">You</span> {c}
                </li>
              ))}
              {comments.length === 0 && <li>Be the first to comment.</li>}
            </ul>
            <div className="flex gap-2">
              <input
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Add a comment"
                maxLength={240}
                className="min-h-11 flex-1 rounded-full border border-line bg-raised px-4 text-sm text-fg"
              />
              <button type="submit" className="min-h-11 rounded-full px-3 text-sm font-semibold text-gold">
                Post
              </button>
            </div>
          </form>
        )}
      </div>
    </article>
  );
}

export function ProfileHeader({
  kind,
  name,
  photo,
  cover,
  city,
  badge,
  followers,
  following,
  onFollow,
  genres,
}: {
  kind: string;
  name: string;
  photo: string;
  cover?: string;
  city: string;
  badge?: BadgeKind | null;
  followers: number;
  following: boolean;
  onFollow: () => void;
  genres?: string[];
}) {
  return (
    <header>
      <div className="cover-frame overflow-hidden bg-raised">
        {cover ? (
          <img src={cover} alt={`${name} cover`} className="h-full w-full object-cover" />
        ) : (
          <div className="h-full w-full bg-raised" />
        )}
      </div>
      <div className="px-4 pb-4">
        <div className="-mt-10 flex items-end gap-3">
          <img src={photo} alt={`${name} profile photo`} className="size-24 rounded-full border-4 border-bg object-cover" />
          <div className="min-w-0 pb-1">
            <h1 className="flex items-center gap-1 font-display text-3xl leading-tight">
              <span className="truncate">{name}</span>
              {badge && <VerifiedBadge kind={badge} compact />}
            </h1>
            <p className="text-sm text-muted">
              {city} · {kind}
            </p>
            {badge && (
              <p className="mt-1">
                <VerifiedBadge kind={badge} />
              </p>
            )}
            <p className="text-sm font-medium">{followers.toLocaleString("en-ZA")} followers</p>
          </div>
        </div>
        <div className="mt-4">
          <button
            type="button"
            aria-pressed={following}
            onClick={onFollow}
            className={`min-h-11 rounded-full px-5 text-sm font-semibold ${
              following ? "border border-line bg-raised" : "bg-gold text-ink"
            }`}
          >
            {following ? "Following" : "Follow"}
          </button>
        </div>
        {genres && genres.length > 0 && (
          <ul className="mt-3 flex flex-wrap gap-2">
            {genres.map((g) => (
              <li key={g} className="rounded-full border border-line px-3 py-1 text-xs text-muted">
                {g}
              </li>
            ))}
          </ul>
        )}
      </div>
    </header>
  );
}

export function Stars({ value }: { value: number }) {
  const full = Math.round(value);
  return (
    <span className="text-gold-2" aria-label={`${value} out of 5`}>
      {"★".repeat(full)}
      {"☆".repeat(5 - full)}
    </span>
  );
}
