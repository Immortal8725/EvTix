"use client";

import { InfiniteList } from "@/components/infinite-list";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Plus, Users, X } from "lucide-react";
import { toast } from "sonner";
import { getToken } from "@/lib/api";
import { createSquad, fetchSquads, rsvpLabel, type SquadSummary } from "@/lib/social-phases";

export default function SquadsPage() {
  const router = useRouter();
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [squads, setSquads] = useState<SquadSummary[] | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const signedIn = !!getToken();
    setAuthed(signedIn);
    if (!signedIn) return;
    fetchSquads().then((r) => setSquads(r.squads || [])).catch(() => setSquads([]));
  }, []);

  async function submitCreate(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const created = await createSquad({ name: name.trim(), description: description.trim() });
      setCreateOpen(false);
      router.push("/squads/" + created.id);
    } catch (err) {
      toast.error((err as Error).message || "Could not create squad.");
    } finally {
      setBusy(false);
    }
  }

  if (authed === false) {
    return (
      <div className="mx-auto max-w-lg space-y-4">
        <h1 className="font-display text-4xl">Squads</h1>
        <p><Link href="/login?next=%2Fsquads" className="font-semibold text-gold underline">Sign in</Link> to plan nights out, run event polls and track who&apos;s going.</p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-lg space-y-5">
      <header className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-muted">Private groups</p>
          <h1 className="font-display text-4xl">Squads</h1>
        </div>
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-action px-4 text-sm font-semibold text-action-fg hover:bg-action-hover"
        >
          <Plus className="size-4" aria-hidden="true" />
          <span>New squad</span>
        </button>
      </header>

      <p className="text-sm text-paper/75">
        Plan events with friends: group chat, quick event polls, live Going / Interested status and WhatsApp join links tied to your <Link href="/invite" className="text-gold underline">referral credit</Link>.
      </p>

      {squads === null ? (
        <p className="py-6 text-center text-sm text-muted">Loading your squads…</p>
      ) : squads.length === 0 ? (
        <div className="rounded-2xl border border-line bg-[var(--card-bg)] p-8 text-center">
          <Users className="mx-auto size-8 text-gold" aria-hidden="true" />
          <p className="mt-2 text-base font-semibold text-paper">No squads yet</p>
          <p className="mt-1 text-xs text-muted">Create a private squad or tap &ldquo;Plan with friends&rdquo; on any event.</p>
          <button type="button" onClick={() => setCreateOpen(true)} className="mt-4 inline-flex min-h-10 items-center rounded-xl bg-action px-5 text-sm font-semibold text-action-fg">
            Create your first squad
          </button>
        </div>
      ) : (
        <ul className="space-y-3">
          <InfiniteList as="li">
            {squads.map((sq) => (
            <li key={sq.id}>
              <Link href={"/squads/" + sq.id} className="card block p-4 transition-colors hover:border-gold">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="truncate text-base font-semibold text-paper">{sq.name}</h2>
                    {sq.description ? <p className="mt-0.5 line-clamp-1 text-xs text-muted">{sq.description}</p> : null}
                  </div>
                  <span className="shrink-0 rounded-full bg-gold/15 px-2.5 py-0.5 text-[11px] font-semibold text-gold">
                    {rsvpLabel(sq.myRsvp)}
                  </span>
                </div>
                <div className="mt-2.5 flex flex-wrap items-center gap-3 text-xs text-muted">
                  <span>{sq.memberCount} {sq.memberCount === 1 ? "member" : "members"}</span>
                  <span>· {sq.goingCount} going</span>
                  {sq.event && <span className="truncate text-gold">· {sq.event.title}</span>}
                </div>
              </Link>
            </li>
          ))}
          </InfiniteList>
        </ul>
      )}

      {createOpen && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-4 sm:items-center" onClick={() => setCreateOpen(false)}>
          <form onSubmit={submitCreate} className="w-full max-w-sm rounded-2xl border border-line bg-[var(--card-bg)] p-5 text-paper shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold">New private squad</h2>
              <button type="button" onClick={() => setCreateOpen(false)} aria-label="Close" className="inline-flex size-8 items-center justify-center rounded-full bg-[var(--surface)]"><X className="size-4" /></button>
            </div>
            <label className="mt-4 block">
              <span className="text-xs font-semibold text-muted">Squad name</span>
              <input type="text" value={name} onChange={(e) => setName(e.target.value)} required maxLength={80} placeholder="Pretoria Friday Crew" className="mt-1 min-h-11 w-full rounded-xl border border-line bg-input px-3 text-sm text-paper focus:border-gold focus:outline-none" />
            </label>
            <label className="mt-3 block">
              <span className="text-xs font-semibold text-muted">Description (optional)</span>
              <input type="text" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={240} placeholder="Amapiano, Braam & weekend plans" className="mt-1 min-h-11 w-full rounded-xl border border-line bg-input px-3 text-sm text-paper focus:border-gold focus:outline-none" />
            </label>
            <button type="submit" disabled={busy} className="mt-4 inline-flex min-h-10 w-full items-center justify-center rounded-xl bg-action px-4 text-sm font-semibold text-action-fg hover:bg-action-hover disabled:opacity-60">
              {busy ? "Creating…" : "Create squad"}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
