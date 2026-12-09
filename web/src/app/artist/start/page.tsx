"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api, getToken } from "@/lib/api";
import { Button, Field, Input, Textarea } from "@/components/ui";

type Application = {
  id: string;
  name: string;
  bio: string | null;
  genres: string | null;
  proofUrl: string;
  status: "pending" | "approved" | "rejected";
};
type Overview = { artistProfiles: { id: string; name: string; slug: string }[]; application: Application | null };
type Existing = { id: string; name: string; slug: string; verified: boolean };
const login = "/login?next=%2Fartist%2Fstart";

export default function ArtistStartPage() {
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [data, setData] = useState<Overview | null>(null);
  const [name, setName] = useState("");
  const [bio, setBio] = useState("");
  const [genres, setGenres] = useState("");
  const [proofUrl, setProofUrl] = useState("");
  const [matches, setMatches] = useState<Existing[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [finding, setFinding] = useState(false);
  const [error, setError] = useState("");

  async function refresh() {
    setError("");
    try {
      const row = await api<Overview>("/api/v1/artists/onboarding");
      setData(row);
      if (row.application?.status === "rejected") {
        setName(row.application.name);
        setBio(row.application.bio ?? "");
        setGenres(row.application.genres ?? "");
        setProofUrl(row.application.proofUrl);
      }
    } catch (err) {
      setError((err as Error).message);
    }
  }

  useEffect(() => {
    const token = Boolean(getToken());
    setSignedIn(token);
    if (token) void refresh();
  }, []);

  async function findExisting() {
    setFinding(true);
    setError("");
    try {
      setMatches(await api<Existing[]>(`/api/v1/profiles/artists/search?q=${encodeURIComponent(name.trim())}`));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setFinding(false);
    }
  }

  return (
    <section className="mx-auto max-w-xl space-y-6">
      <div className="space-y-2">
        <p className="text-xs font-bold uppercase tracking-widest text-gold">Artist profiles</p>
        <h1 className="font-display text-4xl">Create your artist profile</h1>
        <p className="text-muted">Use your existing Azantix phone account. Your profile and posting tools become public after Azantix verifies that you’re the artist or represent them.</p>
      </div>
      {signedIn === null && <p role="status">Loading…</p>}
      {signedIn === false && <Link href={login} className="font-semibold text-gold underline">Sign in or register with your phone</Link>}
      {signedIn && !data && !error && <p role="status">Loading your artist account…</p>}
      {error && <p role="alert" className="rounded-lg border border-line p-3">{error}</p>}
      {signedIn && !data && error && <Button type="button" onClick={() => void refresh()}>Try again</Button>}
      {data?.artistProfiles.length ? (
        <div className="card space-y-3 p-5">
          <h2 className="font-display text-2xl">Your artist profiles</h2>
          {data.artistProfiles.map((p) => (
            <p key={p.id}><Link href={`/artist/${encodeURIComponent(p.slug)}`} className="text-gold underline">{p.name} · Open profile and post</Link></p>
          ))}
        </div>
      ) : null}
      {data?.application?.status === "pending" && <p role="status" className="card p-5"><strong>Under review:</strong> {data.application.name}. This profile isn’t public yet.</p>}
      {data?.application?.status === "approved" && <p role="status"><strong>Approved:</strong> {data.application.name}. Use your profile link above to post.</p>}
      {data?.application?.status === "rejected" && <p role="status">Your application wasn’t approved. You can update your proof and apply again.</p>}
      {data && (!data.application || data.application.status === "rejected") && (
        <form
          className="card space-y-4 p-5"
          onSubmit={async (e) => {
            e.preventDefault();
            if (busy) return;
            setBusy(true);
            setError("");
            try {
              const row = await api<Overview>("/api/v1/artists/onboarding", {
                method: "POST",
                body: JSON.stringify({ name, bio, genres: genres.split(",").map((g) => g.trim()).filter(Boolean), proofUrl }),
              });
              setData(row);
            } catch (err) {
              setError((err as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          <Field label="Artist or stage name">
            <Input value={name} onChange={(e) => { setName(e.target.value); setMatches(null); }} required minLength={2} maxLength={160} />
          </Field>
          <p className="text-sm text-muted">Already listed on Azantix? Claim the existing profile instead of duplicating it.</p>
          <Button type="button" disabled={finding || name.trim().length < 2} onClick={() => void findExisting()}>
            {finding ? "Searching…" : "Find an existing profile"}
          </Button>
          {matches && (matches.length ? (
            <ul className="space-y-2" aria-label="Existing artist profiles">
              {matches.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center gap-3">
                  <Link className="text-gold underline" href={`/artist/${encodeURIComponent(p.slug)}`}>{p.name}</Link>
                  {!p.verified && <Link className="text-gold underline" href={`/claim/artist/${p.id}?name=${encodeURIComponent(p.name)}`}>Claim profile</Link>}
                </li>
              ))}
            </ul>
          ) : <p role="status">No matching artist profiles found.</p>)}
          <Field label="Public bio (optional)">
            <Textarea value={bio} onChange={(e) => setBio(e.target.value)} maxLength={1500} rows={3} />
          </Field>
          <Field label="Genres (optional, comma-separated)">
            <Input value={genres} onChange={(e) => setGenres(e.target.value)} maxLength={180} placeholder="Amapiano, Afro house" />
          </Field>
          <Field label="Public link for verification">
            <Input value={proofUrl} onChange={(e) => setProofUrl(e.target.value)} required type="url" maxLength={300} placeholder="https://…" />
          </Field>
          <p className="text-sm text-muted">Use an official artist page or management website. Only Azantix reviewers see this link; don’t upload identity documents or private information.</p>
          <Button disabled={busy} type="submit">{busy ? "Submitting…" : "Submit for verification"}</Button>
        </form>
      )}
    </section>
  );
}
