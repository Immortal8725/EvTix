"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Button } from "@/components/ui";

type Item = { id: string; name: string; bio: string | null; genres: string | null; proofUrl: string; submittedAt: string };

export default function ArtistReviewPage() {
  const [items, setItems] = useState<Item[] | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function load() {
    setError("");
    try {
      setItems(await api<Item[]>("/api/v1/admin/artists/onboarding"));
    } catch (err) {
      setError((err as Error).message);
    }
  }
  useEffect(() => { void load(); }, []);

  async function decide(id: string, decision: "approve" | "reject") {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await api(`/api/v1/admin/artists/onboarding/${id}/decision`, { method: "POST", body: JSON.stringify({ decision }) });
      setPicked(null);
      await load();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-4">
      <h1 className="font-display text-4xl">Artist applications</h1>
      <p className="text-muted">Confirm the applicant controls the artist’s official account or is an authorized representative. A public URL alone does not prove ownership. Approving publishes a verified profile and enables posting for that owner.</p>
      {error && <p role="alert">{error} <Button type="button" onClick={() => void load()}>Try again</Button></p>}
      {!items && !error && <p role="status">Loading applications…</p>}
      {items?.length === 0 && <p role="status">No pending applications.</p>}
      {items?.map((p) => (
        <article className="card space-y-3 p-5" key={p.id}>
          <h2 className="font-display text-2xl">{p.name}</h2>
          {p.genres && <p>{p.genres}</p>}
          {p.bio && <p>{p.bio}</p>}
          <p className="break-all text-sm">Submitted proof (untrusted external site): {p.proofUrl}</p>
          <div className="flex flex-wrap gap-3">
            {picked === p.id ? (
              <>
                <Button disabled={busy} type="button" onClick={() => void decide(p.id, "approve")}>Confirm verified publication</Button>
                <Button disabled={busy} type="button" onClick={() => setPicked(null)}>Cancel</Button>
              </>
            ) : (
              <>
                <Button disabled={busy} type="button" onClick={() => setPicked(p.id)}>Approve…</Button>
                <Button disabled={busy} type="button" onClick={() => void decide(p.id, "reject")}>Reject</Button>
              </>
            )}
          </div>
        </article>
      ))}
    </section>
  );
}
