"use client";

import { InfiniteList } from "@/components/infinite-list";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Compass, Plus, Search, Users, X } from "lucide-react";
import { toast } from "sonner";
import { getToken } from "@/lib/api";
import {
  categoryLabel,
  createCommunity,
  fetchCommunities,
  joinCommunity,
  leaveCommunity,
  type CommunityCategory,
  type CommunityItem,
} from "@/lib/social-phases";

export default function CommunitiesPage() {
  const router = useRouter();
  const [category, setCategory] = useState<string>("");
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<CommunityItem[] | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState("");
  const [newCat, setNewCat] = useState<CommunityCategory>("INTEREST");
  const [city, setCity] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    const timer = setTimeout(() => {
      fetchCommunities(category, query)
        .then((r) => { if (live) setItems(r.communities || []); })
        .catch(() => { if (live) setItems([]); });
    }, 150);
    return () => { live = false; clearTimeout(timer); };
  }, [category, query]);

  async function toggleJoin(item: CommunityItem) {
    if (!getToken()) {
      router.push("/login?next=%2Fcommunities");
      return;
    }
    try {
      const updated = item.joined ? await leaveCommunity(item.slug) : await joinCommunity(item.slug);
      setItems((prev) => (prev || []).map((c) => (c.slug === item.slug ? updated : c)));
    } catch (e) {
      toast.error((e as Error).message || "Could not update club membership.");
    }
  }

  async function submitCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!getToken()) {
      router.push("/login?next=%2Fcommunities");
      return;
    }
    setBusy(true);
    try {
      const created = await createCommunity({ name: name.trim(), category: newCat, city: city.trim(), description: description.trim() });
      setCreateOpen(false);
      router.push("/communities/" + encodeURIComponent(created.slug));
    } catch (err) {
      toast.error((err as Error).message || "Could not create club.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <header className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-muted">Public clubs</p>
          <h1 className="font-display text-4xl">Communities</h1>
        </div>
        <button type="button" onClick={() => setCreateOpen(true)} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-action px-4 text-sm font-semibold text-action-fg hover:bg-action-hover">
          <Plus className="size-4" aria-hidden="true" />
          <span>New club</span>
        </button>
      </header>

      <label className="focus-shell flex min-h-11 items-center gap-2 rounded-xl bg-input px-3 text-muted focus-within:ring-2 focus-within:ring-gold">
        <Search className="size-4 shrink-0" aria-hidden="true" />
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search clubs by city, campus or vibe" className="min-h-11 w-full bg-transparent text-sm text-paper placeholder:text-muted focus:outline-none" />
      </label>

      <div className="flex gap-2 overflow-x-auto pb-1">
        {[
          { key: "", label: "All" },
          { key: "CITY", label: "City" },
          { key: "CAMPUS", label: "Campus" },
          { key: "INTEREST", label: "Interest" },
        ].map((chip) => (
          <button
            key={chip.key}
            type="button"
            onClick={() => setCategory(chip.key)}
            className={"min-h-9 shrink-0 rounded-full px-4 text-xs font-semibold transition-colors " + (category === chip.key ? "bg-gold text-ink" : "bg-[var(--surface)] text-muted hover:text-paper")}
          >
            {chip.label}
          </button>
        ))}
      </div>

      {items === null ? (
        <p className="py-8 text-center text-sm text-muted">Loading communities…</p>
      ) : items.length === 0 ? (
        <div className="card p-8 text-center">
          <Compass className="mx-auto size-7 text-gold" />
          <p className="mt-2 text-sm text-muted">No clubs match that filter yet.</p>
        </div>
      ) : (
        <ul className="space-y-3">
          <InfiniteList as="li" loop={!query.trim()} resetKey={JSON.stringify([category, query])}>
            {items.map((c) => (
            <li key={c.id} className="card flex items-start justify-between gap-3 p-4">
              <Link href={"/communities/" + encodeURIComponent(c.slug)} className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-semibold text-paper hover:text-gold">{c.name}</h2>
                  <span className="rounded-full bg-[var(--surface)] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-gold">
                    {categoryLabel(c.category)}
                  </span>
                  {c.city && <span className="text-xs text-muted">· {c.city}</span>}
                </div>
                {c.description && <p className="mt-1 line-clamp-2 text-xs text-paper/80">{c.description}</p>}
                <p className="mt-2 flex items-center gap-1.5 text-xs text-muted">
                  <Users className="size-3.5 text-gold" aria-hidden="true" />
                  <span>{c.memberCount} {c.memberCount === 1 ? "member" : "members"} · {c.postCount} {c.postCount === 1 ? "post" : "posts"}</span>
                </p>
              </Link>
              <button
                type="button"
                onClick={() => toggleJoin(c)}
                className={"min-h-9 shrink-0 rounded-lg px-3.5 text-xs font-semibold " + (c.joined ? "border border-line bg-[var(--surface)] text-paper" : "bg-action text-action-fg")}
              >
                {c.joined ? "Joined" : "Join"}
              </button>
            </li>
          ))}
          </InfiniteList>
        </ul>
      )}

      {createOpen && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-4 sm:items-center" onClick={() => setCreateOpen(false)}>
          <form onSubmit={submitCreate} className="w-full max-w-sm rounded-2xl border border-line bg-[var(--card-bg)] p-5 text-paper shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold">Create a public club</h2>
              <button type="button" onClick={() => setCreateOpen(false)} aria-label="Close" className="inline-flex size-8 items-center justify-center rounded-full bg-[var(--surface)]"><X className="size-4" /></button>
            </div>
            <label className="mt-3 block">
              <span className="text-xs font-semibold text-muted">Club name</span>
              <input type="text" value={name} onChange={(e) => setName(e.target.value)} required maxLength={80} placeholder="Soweto Jazz Lovers" className="mt-1 min-h-10 w-full rounded-xl border border-line bg-input px-3 text-sm text-paper focus:border-gold focus:outline-none" />
            </label>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <label className="block">
                <span className="text-xs font-semibold text-muted">Category</span>
                <select value={newCat} onChange={(e) => setNewCat(e.target.value as CommunityCategory)} className="mt-1 min-h-10 w-full rounded-xl border border-line bg-input px-3 text-sm text-paper">
                  <option value="CITY">City</option>
                  <option value="CAMPUS">Campus</option>
                  <option value="INTEREST">Interest</option>
                </select>
              </label>
              <label className="block">
                <span className="text-xs font-semibold text-muted">City</span>
                <input type="text" value={city} onChange={(e) => setCity(e.target.value)} maxLength={64} placeholder="Johannesburg" className="mt-1 min-h-10 w-full rounded-xl border border-line bg-input px-3 text-sm text-paper focus:border-gold focus:outline-none" />
              </label>
            </div>
            <label className="mt-3 block">
              <span className="text-xs font-semibold text-muted">Description</span>
              <textarea value={description} onChange={(e) => setDescription(e.target.value)} maxLength={280} rows={3} placeholder="What brings this community together?" className="mt-1 w-full rounded-xl border border-line bg-input p-3 text-sm text-paper focus:border-gold focus:outline-none" />
            </label>
            <button type="submit" disabled={busy} className="mt-4 inline-flex min-h-10 w-full items-center justify-center rounded-xl bg-action px-4 text-sm font-semibold text-action-fg">
              {busy ? "Creating…" : "Create club"}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
