import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { Shell } from "@/components/azantix/shell";
import { VerifiedBadge } from "@/components/azantix/pieces";
import { artists, venues } from "@/lib/azantix/data";
import {
  EMPTY_CLAIMS,
  PROFILE_LABEL,
  PROFILE_PHOTO,
  sessionPerson,
  useAz,
  type BadgeKind,
  type ProfileKind,
} from "@/lib/azantix/store";

export const Route = createFileRoute("/profiles")({ component: ProfilesPage });

const KINDS: ProfileKind[] = ["artist", "venue", "society", "affiliate"];
const ROLE_BADGES: BadgeKind[] = ["artist", "venue", "society", "affiliate", "organizer", "crew", "vendor", "scanner", "superadmin"];

const DETAIL: Record<ProfileKind, string> = {
  artist: "Genres",
  venue: "Address",
  society: "Who it is for",
  affiliate: "How you bring people",
};

function href(kind: ProfileKind, slug: string) {
  if (kind === "artist") return { to: "/artists/$slug" as const, params: { slug } };
  if (kind === "venue") return { to: "/venues/$slug" as const, params: { slug } };
  if (kind === "society") return { to: "/societies/$slug" as const, params: { slug } };
  return { to: "/affiliates/$slug" as const, params: { slug } };
}

function ProfilesPage() {
  const person = useAz(sessionPerson);
  const claims = useAz((s) => s.profileClaims ?? EMPTY_CLAIMS);
  const apply = useAz((s) => s.applyProfile);
  const [kind, setKind] = useState<ProfileKind>("artist");
  const [name, setName] = useState("");
  const [city, setCity] = useState("");
  const [detail, setDetail] = useState("");
  const [bio, setBio] = useState("");
  const open = claims.filter((item) => item.status !== "declined");

  return (
    <Shell>
      <div className="space-y-6 px-4 py-5">
        <div>
          <p className="text-xs font-semibold tracking-widest text-gold uppercase">Checked profiles</p>
          <h1 className="font-display text-4xl">Who's verified</h1>
          <p className="mt-1 text-sm text-muted">
            Each kind keeps its own badge. A superadmin turns it on after a check. Buyer, organiser, crew, vendor, and gate stay roles.
          </p>
        </div>

        <ul className="flex flex-wrap gap-2" aria-label="Badge styles">
          {ROLE_BADGES.map((badge) => (
            <li key={badge}>
              <VerifiedBadge kind={badge} />
            </li>
          ))}
        </ul>

        <section className="space-y-2">
          <h2 className="font-display text-2xl">Artists</h2>
          {artists.map((artist) => (
            <Link key={artist.slug} to="/artists/$slug" params={{ slug: artist.slug }} className="flex items-center gap-3 text-sm font-semibold">
              <img src={artist.photo} alt="" className="size-10 rounded-full object-cover" />
              {artist.name}
              {artist.verified && <VerifiedBadge kind="artist" compact />}
            </Link>
          ))}
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-2xl">Venues</h2>
          {venues.map((venue) => (
            <Link key={venue.slug} to="/venues/$slug" params={{ slug: venue.slug }} className="flex items-center gap-3 text-sm font-semibold">
              <img src={venue.photo} alt="" className="size-10 rounded-xl object-cover" />
              {venue.name}
              {venue.verified && <VerifiedBadge kind="venue" compact />}
            </Link>
          ))}
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-2xl">New profiles</h2>
          {open.length === 0 && <p className="text-sm text-muted">None waiting or verified yet.</p>}
          {open.map((item) => (
            <Link key={item.id} {...href(item.kind, item.slug)} className="flex items-center gap-3 text-sm">
              <img src={PROFILE_PHOTO[item.kind]} alt="" className="size-10 rounded-full object-cover" />
              <span className="font-semibold">{item.name}</span>
              <span className="text-muted">{PROFILE_LABEL[item.kind]}</span>
              {item.status === "verified" ? <VerifiedBadge kind={item.kind} compact /> : <span className="text-muted">Not verified yet</span>}
            </Link>
          ))}
        </section>

        {person && (
          <form
            className="space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              apply(kind, name, city, detail, bio);
              setName("");
              setDetail("");
              setBio("");
            }}
          >
            <h2 className="font-display text-2xl">Ask to be checked</h2>
            <div className="flex flex-wrap gap-2">
              {KINDS.map((item) => (
                <button
                  key={item}
                  type="button"
                  aria-pressed={kind === item}
                  onClick={() => setKind(item)}
                  className={`min-h-11 rounded-full px-4 text-sm font-semibold ${kind === item ? "bg-gold text-ink" : "border border-line"}`}
                >
                  {PROFILE_LABEL[item]}
                </button>
              ))}
            </div>
            <input value={name} onChange={(event) => setName(event.target.value)} required placeholder="Name" className="min-h-11 w-full rounded-xl border border-line bg-raised px-3" />
            <input value={city} onChange={(event) => setCity(event.target.value)} placeholder="City" className="min-h-11 w-full rounded-xl border border-line bg-raised px-3" />
            <input value={detail} onChange={(event) => setDetail(event.target.value)} placeholder={DETAIL[kind]} className="min-h-11 w-full rounded-xl border border-line bg-raised px-3" />
            <textarea value={bio} onChange={(event) => setBio(event.target.value)} required maxLength={400} placeholder="Short bio" className="min-h-20 w-full rounded-xl border border-line bg-raised px-3 py-2" />
            <button type="submit" className="min-h-11 rounded-full bg-gold px-5 text-sm font-semibold text-ink">
              Send for a check
            </button>
          </form>
        )}
      </div>
    </Shell>
  );
}
