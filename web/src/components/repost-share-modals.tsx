"use client";

import { useEffect, useState } from "react";
import { Check, Copy, ExternalLink, Repeat2, Search, Send, Share2, Users, X } from "lucide-react";
import { toast } from "sonner";
import { getToken } from "@/lib/api";
import { nativeShare, whatsAppHref } from "@/lib/share";
import { searchPeople, type SocialProfile } from "@/lib/social";
import { fetchSquads, postSquadMessage, sendDmMessage, startDmThread, type SquadSummary } from "@/lib/social-phases";
import {
  availablePostAsOptions,
  repostToWall,
  type PostAsRole,
  type ShopSummary,
  type SocialPost,
  type WallRoles,
} from "@/lib/shops";

export type RepostTarget =
  | { kind: "post"; id: string; title: string; subtitle?: string }
  | { kind: "shop"; id: string; title: string; subtitle?: string }
  | { kind: "event"; id: string; title: string; subtitle?: string };

export function RepostModal({
  open,
  onClose,
  target,
  roles,
  myShops = [],
  isPreview = false,
  onReposted,
  successMessage = "Reposted to your Wall",
}: {
  open: boolean;
  onClose: () => void;
  target: RepostTarget | null;
  roles?: Partial<WallRoles>;
  myShops?: ShopSummary[];
  isPreview?: boolean;
  onReposted?: (created: SocialPost) => void;
  /** Toast shown after a successful repost. Home Event cards say "Reposted to your feed". */
  successMessage?: string;
}) {
  const [quote, setQuote] = useState("");
  const [postAs, setPostAs] = useState<PostAsRole>("PERSONAL");
  const [selectedShopId, setSelectedShopId] = useState("");
  const [busy, setBusy] = useState(false);

  const options = availablePostAsOptions(roles, myShops);

  useEffect(() => {
    if (open) {
      setQuote("");
      setPostAs("PERSONAL");
      setSelectedShopId(myShops[0]?.id ?? "");
    }
  }, [open, myShops]);

  if (!open || !target) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!target) return;
    if (isPreview) {
      toast.success("Preview mode — reposted to your Wall");
      onClose();
      return;
    }
    if (!getToken()) {
      toast.error("Sign in to repost to your Wall.");
      return;
    }
    setBusy(true);
    try {
      const created = await repostToWall({
        postId: target.kind === "post" ? target.id : undefined,
        shopId: target.kind === "shop" ? target.id : undefined,
        eventId: target.kind === "event" ? target.id : undefined,
        caption: quote,
        postAs,
        asShopId: postAs === "SHOP" ? selectedShopId || myShops[0]?.id || null : null,
      });
      toast.success(successMessage);
      onReposted?.(created);
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not repost right now.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="repost-modal-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-4 sm:items-center"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md space-y-4 rounded-2xl border border-line bg-[var(--card-bg)] p-5 text-paper shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Repeat2 className="size-4 text-[var(--gold-text)]" aria-hidden="true" />
            <h2 id="repost-modal-title" className="text-base font-semibold">Repost to your Wall</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="inline-flex size-9 items-center justify-center rounded-full bg-[var(--surface)] text-paper"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        <div className="rounded-xl border border-line bg-[var(--surface)] p-3">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
            {target.kind === "shop" ? "Shop" : target.kind === "event" ? "Event" : "Post"}
          </p>
          <p className="mt-0.5 line-clamp-2 text-sm font-semibold text-paper">{target.title}</p>
          {target.subtitle && <p className="mt-0.5 line-clamp-1 text-xs text-muted">{target.subtitle}</p>}
        </div>

        {options.length > 1 && (
          <div className="space-y-1.5">
            <span className="text-xs font-semibold text-muted">Post as</span>
            <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Post as role">
              {options.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  role="radio"
                  aria-checked={postAs === opt.value}
                  onClick={() => setPostAs(opt.value)}
                  className={
                    "inline-flex min-h-8 items-center rounded-full border px-3 text-xs font-semibold transition-colors " +
                    (postAs === opt.value
                      ? "border-gold bg-gold text-ink"
                      : "border-line bg-[var(--surface)] text-paper hover:border-gold")
                  }
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {postAs === "SHOP" && myShops.length > 1 && (
          <select
            value={selectedShopId}
            onChange={(e) => setSelectedShopId(e.target.value)}
            className="min-h-10 w-full rounded-xl border border-line bg-input px-3 text-sm text-paper focus:border-gold focus:outline-none"
          >
            {myShops.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
        )}

        <textarea
          rows={3}
          maxLength={500}
          value={quote}
          onChange={(e) => setQuote(e.target.value)}
          placeholder="Add a short quote (optional)…"
          className="w-full rounded-xl border border-line bg-input p-3 text-sm text-paper placeholder:text-muted focus:border-gold focus:outline-none"
        />

        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-10 items-center rounded-xl border border-line bg-[var(--surface)] px-4 text-sm font-semibold text-paper"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-action px-4 text-sm font-semibold text-action-fg hover:bg-action-hover disabled:opacity-60"
          >
            <Repeat2 className="size-4" aria-hidden="true" />
            {busy ? "Reposting…" : "Repost"}
          </button>
        </div>
      </form>
    </div>
  );
}

export function ShareItemModal({
  open,
  onClose,
  title,
  text,
  url,
  isPreview = false,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  text: string;
  url: string;
  isPreview?: boolean;
}) {
  const [copied, setCopied] = useState(false);
  const [query, setQuery] = useState("");
  const [note, setNote] = useState("");
  const [people, setPeople] = useState<SocialProfile[]>([]);
  const [squads, setSquads] = useState<SquadSummary[]>([]);
  const [sentIds, setSentIds] = useState<Record<string, boolean>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const fullUrl =
    url.startsWith("http://") || url.startsWith("https://")
      ? url
      : (typeof window !== "undefined" ? window.location.origin : "https://www.azantix.co.za") + url;

  useEffect(() => {
    if (!open || isPreview || !getToken()) return;
    let live = true;
    fetchSquads().then((r) => { if (live) setSquads(r.squads || []); }).catch(() => {});
    searchPeople(query, 15).then((r) => { if (live) setPeople((r.people || []).filter((p) => !p.isSelf)); }).catch(() => {});
    return () => { live = false; };
  }, [open, query, isPreview]);

  if (!open) return null;

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopied(true);
      toast.success("Link copied");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Could not copy link");
    }
  }

  async function handleNativeShare() {
    try {
      const r = await nativeShare({ title, text, url: fullUrl });
      if (r === "copied") {
        setCopied(true);
        toast.success("Link copied");
        setTimeout(() => setCopied(false), 2000);
      }
    } catch {
      /* user cancelled */
    }
  }

  async function sendToPerson(person: SocialProfile) {
    setBusyId("u:" + person.userId);
    try {
      const thread = await startDmThread(person.handle);
      const body = [note.trim() || text, fullUrl].filter(Boolean).join("\n");
      await sendDmMessage(thread.id, { body });
      setSentIds((prev) => ({ ...prev, ["u:" + person.userId]: true }));
      toast.success("Sent to @" + person.handle);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not send message.");
    } finally {
      setBusyId(null);
    }
  }

  async function sendToSquad(squad: SquadSummary) {
    setBusyId("s:" + squad.id);
    try {
      const body = [note.trim() || text, fullUrl].filter(Boolean).join("\n");
      await postSquadMessage(squad.id, { body });
      setSentIds((prev) => ({ ...prev, ["s:" + squad.id]: true }));
      toast.success("Sent to " + squad.name);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not send to squad.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-item-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-4 sm:items-center"
      onClick={onClose}
    >
      <div
        className="max-h-[85vh] w-full max-w-md space-y-4 overflow-y-auto rounded-2xl border border-line bg-[var(--card-bg)] p-5 text-paper shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="min-w-0">
            <h2 id="share-item-title" className="text-base font-semibold">Share &amp; Send</h2>
            <p className="truncate text-xs text-muted">{title}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="inline-flex size-9 items-center justify-center rounded-full bg-[var(--surface)] text-paper"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={copyLink}
            className="inline-flex min-h-11 flex-col items-center justify-center gap-1 rounded-xl border border-line bg-[var(--surface)] px-2 py-2 text-xs font-semibold text-paper hover:border-gold"
          >
            {copied ? <Check className="size-4 text-gold" aria-hidden="true" /> : <Copy className="size-4 text-gold" aria-hidden="true" />}
            {copied ? "Copied" : "Copy link"}
          </button>
          <a
            href={whatsAppHref(`${text} ${fullUrl}`)}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-11 flex-col items-center justify-center gap-1 rounded-xl border border-line bg-[var(--surface)] px-2 py-2 text-xs font-semibold text-paper hover:border-gold"
          >
            <ExternalLink className="size-4 text-gold" aria-hidden="true" />
            WhatsApp
          </a>
          <button
            type="button"
            onClick={handleNativeShare}
            className="inline-flex min-h-11 flex-col items-center justify-center gap-1 rounded-xl border border-line bg-[var(--surface)] px-2 py-2 text-xs font-semibold text-paper hover:border-gold"
          >
            <Share2 className="size-4 text-gold" aria-hidden="true" />
            More…
          </button>
        </div>

        <div className="border-t border-line pt-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">Send to DM or Squad</p>
          {!getToken() && !isPreview ? (
            <p className="mt-2 text-xs text-muted">Sign in to forward directly to your friends or squads on Azantix.</p>
          ) : (
            <>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={240}
                placeholder="Add a note (optional)…"
                className="mt-2 min-h-10 w-full rounded-xl border border-line bg-input px-3 text-sm text-paper placeholder:text-muted focus:border-gold focus:outline-none"
              />
              <label className="focus-shell mt-2 flex min-h-10 items-center gap-2 rounded-xl bg-input px-3 text-muted focus-within:ring-2 focus-within:ring-gold">
                <Search className="size-4 shrink-0" aria-hidden="true" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search friends or @handle"
                  className="min-h-10 w-full bg-transparent text-sm text-paper placeholder:text-muted focus:outline-none"
                />
              </label>

              {squads.length > 0 && (
                <div className="mt-3 space-y-1.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">Squads</p>
                  {squads.slice(0, 4).map((s) => (
                    <div key={s.id} className="flex items-center justify-between gap-2 rounded-xl bg-[var(--surface)] px-3 py-2">
                      <span className="flex min-w-0 items-center gap-2 text-xs font-semibold text-paper">
                        <Users className="size-3.5 shrink-0 text-gold" aria-hidden="true" />
                        <span className="truncate">{s.name}</span>
                      </span>
                      <button
                        type="button"
                        disabled={busyId === "s:" + s.id || sentIds["s:" + s.id]}
                        onClick={() => void sendToSquad(s)}
                        className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-lg bg-action px-2.5 text-xs font-semibold text-action-fg disabled:opacity-60"
                      >
                        {sentIds["s:" + s.id] ? "Sent" : <><Send className="size-3" aria-hidden="true" /> Send</>}
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {people.length > 0 && (
                <div className="mt-3 space-y-1.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">People</p>
                  {people.slice(0, 5).map((p) => (
                    <div key={p.userId} className="flex items-center justify-between gap-2 rounded-xl bg-[var(--surface)] px-3 py-2">
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-paper">{p.displayName}</p>
                        <p className="truncate text-[11px] text-muted">@{p.handle}</p>
                      </div>
                      <button
                        type="button"
                        disabled={busyId === "u:" + p.userId || sentIds["u:" + p.userId]}
                        onClick={() => void sendToPerson(p)}
                        className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-lg bg-action px-2.5 text-xs font-semibold text-action-fg disabled:opacity-60"
                      >
                        {sentIds["u:" + p.userId] ? "Sent" : <><Send className="size-3" aria-hidden="true" /> Send</>}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
