"use client";

import { useEffect, useState } from "react";
import { Check, ChevronLeft, Globe, Lock, Star, Users, UserCheck, UserX, Search } from "lucide-react";
import {
  AUDIENCE_OPTIONS,
  addCloseFriend,
  getCloseFriends,
  needsPeople,
  removeCloseFriend,
  searchAudiencePeople,
  type AudienceChoice,
  type AudiencePerson,
  type PostAudience,
} from "@/lib/post-audience";

function AudienceIcon({ audience, className }: { audience: PostAudience | string | null | undefined; className?: string }) {
  const c = className ?? "size-4";
  switch (audience) {
    case "FOLLOWERS": return <Users className={c} aria-hidden="true" />;
    case "CLOSE_FRIENDS": return <Star className={c + " fill-current text-emerald-500"} aria-hidden="true" />;
    case "ONLY_SHOW": return <UserCheck className={c} aria-hidden="true" />;
    case "DONT_SHOW": return <UserX className={c} aria-hidden="true" />;
    case "ONLY_ME": return <Lock className={c} aria-hidden="true" />;
    default: return <Globe className={c} aria-hidden="true" />;
  }
}

export { AudienceIcon };

function PersonRow({ person, checked, onToggle }: { person: AudiencePerson; checked: boolean; onToggle: () => void }) {
  return (
    <button type="button" onClick={onToggle} aria-pressed={checked} className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-[var(--surface)]">
      <span className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full border border-line bg-[var(--surface)] text-sm font-bold text-paper">
        {person.avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={person.avatarUrl} alt="" className="size-full object-cover" />
        ) : (person.name || person.handle || "?").charAt(0).toUpperCase()}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold text-paper">{person.name || person.handle || "Member"}</span>
        {person.handle ? <span className="block truncate text-xs text-muted">@{person.handle}</span> : null}
      </span>
      <span className={"flex size-6 items-center justify-center rounded-full border " + (checked ? "border-gold bg-gold text-black" : "border-line")}>
        {checked ? <Check className="size-4" aria-hidden="true" /> : null}
      </span>
    </button>
  );
}

/** Facebook-style "Who can see your post?" bottom sheet. */
export function AudienceSheet({
  open,
  value,
  onDone,
  onClose,
  title = "Who can see your post?",
}: {
  open: boolean;
  value: AudienceChoice;
  onDone: (choice: AudienceChoice) => void;
  onClose: () => void;
  title?: string;
}) {
  const [audience, setAudience] = useState<PostAudience>(value.audience);
  const [picked, setPicked] = useState<string[]>(value.userIds);
  const [setDefault, setSetDefault] = useState(false);
  const [view, setView] = useState<"main" | "people" | "close">("main");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<AudiencePerson[]>([]);
  const [close, setClose] = useState<{ close: AudiencePerson[]; mutuals: AudiencePerson[] }>({ close: [], mutuals: [] });
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setAudience(value.audience);
    setPicked(value.userIds);
    setSetDefault(false);
    setView("main");
    setError("");
  }, [open, value.audience, value.userIds]);

  useEffect(() => {
    if (view !== "people") return;
    let alive = true;
    const t = setTimeout(() => {
      searchAudiencePeople(query).then((r) => { if (alive) setResults(r); }).catch(() => { if (alive) setResults([]); });
    }, 200);
    return () => { alive = false; clearTimeout(t); };
  }, [view, query]);

  useEffect(() => {
    if (view !== "close") return;
    getCloseFriends().then(setClose).catch(() => setError("Could not load your Close Friends."));
  }, [view]);

  if (!open) return null;

  function choose(a: PostAudience) {
    setAudience(a);
    if (needsPeople(a)) {
      setView("people");
      setQuery("");
    }
  }

  function done() {
    if (needsPeople(audience) && picked.length === 0 && audience === "ONLY_SHOW") {
      setError("Pick at least one person.");
      setView("people");
      return;
    }
    onDone({ audience, userIds: needsPeople(audience) ? picked : [], setAsDefault: setDefault });
  }

  async function toggleClose(p: AudiencePerson, isClose: boolean) {
    try {
      if (isClose) await removeCloseFriend(p.id); else await addCloseFriend(p.id);
      setClose(await getCloseFriends());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update Close Friends.");
    }
  }

  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/60 sm:items-center" role="presentation" onClick={onClose} data-testid="audience-sheet-backdrop">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        data-testid="audience-sheet"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[88dvh] w-full max-w-md flex-col rounded-t-3xl border border-line bg-card text-paper shadow-2xl sm:rounded-3xl"
      >
        <div className="mx-auto mt-2 h-1 w-10 rounded-full bg-line sm:hidden" aria-hidden="true" />
        <div className="flex items-center gap-2 px-4 pb-2 pt-3">
          {view !== "main" ? (
            <button type="button" onClick={() => setView("main")} aria-label="Back" className="flex size-10 items-center justify-center rounded-full hover:bg-[var(--surface)]">
              <ChevronLeft className="size-5" aria-hidden="true" />
            </button>
          ) : null}
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-bold">{view === "close" ? "Close Friends" : view === "people" ? (audience === "DONT_SHOW" ? "Don't show to…" : "Only show to…") : title}</h2>
            {view === "main" ? <p className="text-xs text-muted">Your post will show up in Feed, on your profile and in search results.</p> : null}
          </div>
          <button type="button" onClick={done} className="min-h-10 rounded-full bg-action px-4 text-sm font-semibold text-action-fg" data-testid="audience-done">Done</button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-[calc(5.5rem+env(safe-area-inset-bottom))]">
          {error ? <p className="px-2 pb-2 text-xs text-red-400" role="alert">{error}</p> : null}
          {view === "main" ? (
            <>
              <div role="radiogroup" aria-label="Audience" className="space-y-1">
                {AUDIENCE_OPTIONS.map((o) => (
                  <button
                    key={o.value}
                    type="button"
                    role="radio"
                    aria-checked={audience === o.value}
                    data-testid={"audience-" + o.value}
                    onClick={() => choose(o.value)}
                    className="flex w-full items-center gap-3 rounded-2xl px-2 py-2.5 text-left hover:bg-[var(--surface)]"
                  >
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[var(--surface)] text-paper">
                      <AudienceIcon audience={o.value} className="size-5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold">{o.label}</span>
                      <span className="block text-xs text-muted">{o.hint}{needsPeople(o.value) && audience === o.value && picked.length ? " · " + picked.length + " selected" : ""}</span>
                    </span>
                    <span className={"flex size-5 items-center justify-center rounded-full border-2 " + (audience === o.value ? "border-gold" : "border-line")}>
                      {audience === o.value ? <span className="size-2.5 rounded-full bg-gold" /> : null}
                    </span>
                  </button>
                ))}
              </div>
              <button type="button" onClick={() => setView("close")} className="mt-2 flex w-full items-center gap-3 rounded-2xl border border-line px-3 py-2.5 text-left text-sm font-semibold" data-testid="audience-close-friends-list">
                <Star className="size-4 fill-current text-emerald-500" aria-hidden="true" />
                Create or edit your Close Friends list
              </button>
              <label className="mt-3 flex items-center justify-between gap-3 rounded-2xl bg-[var(--surface)] px-3 py-3 text-sm">
                <span>
                  <span className="block font-semibold">Set as default audience</span>
                  <span className="block text-xs text-muted">New posts will start with this audience.</span>
                </span>
                <input type="checkbox" role="switch" checked={setDefault} onChange={(e) => setSetDefault(e.target.checked)} className="size-5 accent-[var(--gold,#d4af37)]" data-testid="audience-default-toggle" />
              </label>
            </>
          ) : null}

          {view === "people" ? (
            <>
              <label className="mb-2 flex items-center gap-2 rounded-full border border-line bg-[var(--surface)] px-3">
                <Search className="size-4 text-muted" aria-hidden="true" />
                <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search people" aria-label="Search people" className="min-h-10 flex-1 bg-transparent text-sm outline-none" />
              </label>
              <p className="px-2 pb-1 text-xs text-muted">{picked.length} selected</p>
              {results.map((p) => (
                <PersonRow key={p.id} person={p} checked={picked.includes(p.id)} onToggle={() => setPicked((cur) => cur.includes(p.id) ? cur.filter((x) => x !== p.id) : [...cur, p.id])} />
              ))}
            </>
          ) : null}

          {view === "close" ? (
            <>
              {close.mutuals.length === 0 ? <p className="px-2 py-4 text-sm text-muted">Close Friends are chosen from people who follow you and whom you follow back.</p> : null}
              {close.mutuals.map((p) => {
                const isClose = close.close.some((c) => c.id === p.id);
                return <PersonRow key={p.id} person={p} checked={isClose} onToggle={() => void toggleClose(p, isClose)} />;
              })}
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
