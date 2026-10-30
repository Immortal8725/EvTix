"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { Button, Input } from "@/components/ui";

type Venue = { id: string; name: string; address?: string; city?: string; seatCount: number; updatedAt?: string };

/** Saved venue layouts. Build them in an event's seat planner ("Save as new venue"); rename or delete them here. */
export default function SavedVenuesPage() {
  const [venues, setVenues] = useState<Venue[] | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState({ name: "", address: "", city: "" });

  useEffect(() => {
    api<Venue[]>("/api/v1/organizer/venues").then(setVenues).catch((e) => {
      toast.error((e as Error).message);
      setVenues([]);
    });
  }, []);

  async function rename(v: Venue) {
    try {
      const saved = await api<Venue>(`/api/v1/organizer/venues/${v.id}`, { method: "PATCH", body: JSON.stringify(draft) });
      setVenues((all) => (all || []).map((x) => (x.id === v.id ? { ...x, ...saved } : x)));
      setEditing(null);
      toast.success("Venue updated");
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  async function remove(v: Venue) {
    if (!window.confirm(`Delete ${v.name}? Events that already use this layout keep their own copy.`)) return;
    try {
      await api(`/api/v1/organizer/venues/${v.id}`, { method: "DELETE" });
      setVenues((all) => (all || []).filter((x) => x.id !== v.id));
      toast.success("Venue deleted");
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <p className="text-xs uppercase tracking-[0.2em] text-gold">Seat planner</p>
        <h1 className="font-display text-4xl">Saved venues</h1>
        <p className="mt-2 text-paper/80">
          Build a seat layout once, then pick it in the planner for any event at that venue. Each event gets its own copy, so editing an event never
          changes the saved venue unless you choose Update saved venue.
        </p>
      </div>
      {venues === null && <p>Loading your venues…</p>}
      {venues?.length === 0 && (
        <div className="card p-5 text-paper/80">
          No saved venues yet. Open an event, go to <strong>House tools → Reserved seating</strong>, lay out the room and choose Save as new venue.
          <div className="mt-3">
            <Link className="underline" href="/organizer">Go to your events</Link>
          </div>
        </div>
      )}
      <ul className="space-y-3">
        {venues?.map((v) => (
          <li key={v.id} className="card space-y-3 p-5">
            {editing === v.id ? (
              <div className="grid gap-2 sm:grid-cols-3">
                <Input aria-label="Venue name" maxLength={120} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
                <Input aria-label="Address" placeholder="Address" maxLength={200} value={draft.address} onChange={(e) => setDraft({ ...draft, address: e.target.value })} />
                <Input aria-label="City" placeholder="City" maxLength={80} value={draft.city} onChange={(e) => setDraft({ ...draft, city: e.target.value })} />
              </div>
            ) : (
              <div>
                <p className="font-display text-2xl">{v.name}</p>
                <p className="text-sm text-paper/75">{[v.address, v.city].filter(Boolean).join(", ") || "No address yet"}</p>
                <p className="text-sm text-gold-2">{v.seatCount} seats</p>
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              {editing === v.id ? (
                <>
                  <Button variant="ember" disabled={!draft.name.trim()} onClick={() => rename(v)}>Save</Button>
                  <Button variant="ghost" onClick={() => setEditing(null)}>Cancel</Button>
                </>
              ) : (
                <>
                  <Button variant="ghost" onClick={() => { setEditing(v.id); setDraft({ name: v.name, address: v.address || "", city: v.city || "" }); }}>
                    Rename or edit details
                  </Button>
                  <Button variant="ghost" onClick={() => remove(v)}>Delete</Button>
                </>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
