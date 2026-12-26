"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { CalendarPlus, ChevronRight, Church, PenSquare, Plus, Scissors, Send, Store, Ticket, UtensilsCrossed, X } from "lucide-react";
import { SECTOR_CREATE_OPTIONS, type SectorIcon } from "@/lib/sectors";
import { toast } from "sonner";
import { PhotoPicker } from "@/components/photo-picker";
import { getToken, getUser } from "@/lib/api";
import { emitPostCreated } from "@/lib/profile-grid";
import { openPostComposer } from "@/lib/post-composer";
import {
  availablePostAsOptions,
  createSocialPost,
  fetchMyShops,
  type PostAsRole,
  type ShopSummary,
} from "@/lib/shops";

const SECTOR_CREATE_ICONS: Record<SectorIcon, typeof Store> = {
  calendar: CalendarPlus,
  utensils: UtensilsCrossed,
  scissors: Scissors,
  store: Store,
  church: Church,
};

export function CreateSheet({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [composeOpen, setComposeOpen] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [myShops, setMyShops] = useState<ShopSummary[]>([]);
  const [canOrganizer, setCanOrganizer] = useState(false);

  const [postAs, setPostAs] = useState<PostAsRole>("PERSONAL");
  const [selectedShopId, setSelectedShopId] = useState("");
  const [caption, setCaption] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [city, setCity] = useState("");
  const [busy, setBusy] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);

  useEffect(() => {
    if (!open) {
      setComposeOpen(false);
      return;
    }
    const authed = !!getToken();
    const u = getUser();
    setSignedIn(authed);
    const role = (u?.role || "").toLowerCase();
    setCanOrganizer(role === "organizer" || role === "admin");
    if (authed) {
      fetchMyShops()
        .then((r) => {
          const list = r.shops || [];
          setMyShops(list);
          if (list.length > 0) setSelectedShopId(list[0].id);
        })
        .catch(() => setMyShops([]));
    } else {
      setMyShops([]);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const postAsOptions = availablePostAsOptions(
    { canPostPersonal: true, canPostAsShop: myShops.length > 0, canPostAsOrganizer: canOrganizer },
    myShops,
  );

  async function publish(e: React.FormEvent) {
    e.preventDefault();
    if (!signedIn) {
      onClose();
      router.push("/login?next=/posts");
      return;
    }
    setBusy(true);
    try {
      const created = await createSocialPost({
        postAs,
        shopId: postAs === "SHOP" ? selectedShopId || myShops[0]?.id || null : null,
        caption,
        imageUrl: imageUrl || null,
        city,
      });
      emitPostCreated(created);
      const targetUrl = created.authorHandle ? "/u/" + encodeURIComponent(created.authorHandle) : "/posts";
      toast.success("Post published!", {
        action: {
          label: "View post",
          onClick: () => router.push(targetUrl),
        },
      });
      setCaption("");
      setImageUrl("");
      setCity("");
      setComposeOpen(false);
      onClose();
      router.refresh();
      const onFeedOrProfile =
        pathname === "/" ||
        pathname === "/posts" ||
        pathname === "/profile" ||
        pathname.startsWith("/u/");
      if (!onFeedOrProfile) {
        router.push("/posts");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not publish post.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-sheet-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-3 sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="max-h-[88vh] w-full max-w-md overflow-y-auto rounded-3xl border border-line bg-[var(--card-bg)] p-5 text-paper shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-1 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--gold-text)]">Azantix Create</p>
            <h2 id="create-sheet-title" className="font-display text-2xl text-paper">
              {composeOpen ? "New Post" : "What would you like to create?"}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close create sheet"
            className="inline-flex size-9 items-center justify-center rounded-full bg-[var(--surface)] text-paper hover:border hover:border-gold"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        {!composeOpen ? (
          <div className="mt-4 space-y-2.5">
            <button
              type="button"
              onClick={() => {
                onClose();
                if (!getToken()) {
                  router.push("/login?next=/");
                  return;
                }
                openPostComposer({ intent: "write" });
              }}
              className="flex w-full items-center gap-3.5 rounded-2xl border border-gold/40 bg-gold/10 p-3.5 text-left transition-colors hover:bg-gold/15"
            >
              <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-action text-action-fg">
                <PenSquare className="size-5" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-paper">New Post</span>
                <span className="block text-xs text-muted">
                  Post to your Wall &amp; Explore — choose Personal, Shop, or Organiser
                </span>
              </span>
              <ChevronRight className="size-4 shrink-0 text-[var(--gold-text)]" aria-hidden="true" />
            </button>

            <div className="space-y-2" data-testid="sector-create-options">
              <p className="px-1 pt-1 text-xs font-semibold text-muted">List something — pick a sector</p>
              {SECTOR_CREATE_OPTIONS.map(({ href, label, hint, icon }) => {
                const Icon = SECTOR_CREATE_ICONS[icon];
                return (
                  <Link
                    key={href}
                    href={href}
                    onClick={onClose}
                    className="flex w-full items-center gap-3.5 rounded-2xl border border-line bg-[var(--surface)] p-3 text-left transition-colors hover:border-gold"
                  >
                    <span className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-gold/30 bg-[var(--card-bg)] text-[var(--gold-text)]">
                      <Icon className="size-5" aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold text-paper">{label}</span>
                      <span className="block text-xs text-muted">{hint}</span>
                    </span>
                    <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden="true" />
                  </Link>
                );
              })}
            </div>

            <details className="group [&:not([open])>div]:hidden">
              <summary className="cursor-pointer list-none px-1 py-1 text-xs font-semibold text-muted hover:text-paper [&::-webkit-details-marker]:hidden">
                More ways to create
              </summary>
              <div className="mt-2 space-y-2.5">
            <Link
              href="/rsvp/new"
              onClick={onClose}
              className="flex w-full items-center gap-3.5 rounded-2xl border border-line bg-[var(--surface)] p-3.5 text-left transition-colors hover:border-gold"
            >
              <span className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-gold/30 bg-[var(--card-bg)] text-[var(--gold-text)]">
                <CalendarPlus className="size-5" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-paper">Host a Party / RSVP</span>
                <span className="block text-xs text-muted">
                  Parties, weddings &amp; dinners with tables, theme checks &amp; invites
                </span>
              </span>
              <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden="true" />
            </Link>

            <Link
              href="/services/manage"
              onClick={onClose}
              className="flex w-full items-center gap-3.5 rounded-2xl border border-line bg-[var(--surface)] p-3.5 text-left transition-colors hover:border-gold"
            >
              <span className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-gold/30 bg-[var(--card-bg)] text-[var(--gold-text)]">
                <Scissors className="size-5" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-paper">Offer a service</span>
                <span className="block text-xs text-muted">
                  DJs, photography, beauty, trades, tutoring &amp; skills
                </span>
              </span>
              <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden="true" />
            </Link>

            <Link
              href="/shops/manage"
              onClick={onClose}
              className="flex w-full items-center gap-3.5 rounded-2xl border border-line bg-[var(--surface)] p-3.5 text-left transition-colors hover:border-gold"
            >
              <span className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-gold/30 bg-[var(--card-bg)] text-[var(--gold-text)]">
                <Store className="size-5" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-paper">Manage my shop</span>
                <span className="block text-xs text-muted">
                  Food menus, catering, fashion, merch &amp; local goods
                </span>
              </span>
              <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden="true" />
            </Link>

            <Link
              href="/organizer/events/new"
              onClick={onClose}
              className="flex w-full items-center gap-3.5 rounded-2xl border border-line bg-[var(--surface)] p-3.5 text-left transition-colors hover:border-gold"
            >
              <span className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-gold/30 bg-[var(--card-bg)] text-[var(--gold-text)]">
                <CalendarPlus className="size-5" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-paper">Create an Event</span>
                <span className="block text-xs text-muted">
                  Launch tickets, attach partner shops, and grow your audience
                </span>
              </span>
              <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden="true" />
            </Link>

              </div>
            </details>

            <Link
              href="/resale"
              onClick={onClose}
              className="flex w-full items-center gap-3.5 rounded-2xl border border-line bg-[var(--surface)] p-3.5 text-left transition-colors hover:border-gold"
            >
              <span className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-gold/30 bg-[var(--card-bg)] text-[var(--gold-text)]">
                <Ticket className="size-5" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-paper">Resell a Ticket</span>
                <span className="block text-xs text-muted">
                  List a verified ticket safely on the Azantix Marketplace
                </span>
              </span>
              <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden="true" />
            </Link>
          </div>
        ) : (
          <form onSubmit={publish} className="mt-4 space-y-3">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-muted">Post as</span>
                {myShops.length === 0 && (
                  <span className="flex gap-2">
                    <Link href="/shops/manage" onClick={onClose} className="text-[11px] font-semibold text-[var(--gold-text)] hover:underline">
                      + Open a shop
                    </Link>
                    <Link href="/services/manage" onClick={onClose} className="text-[11px] font-semibold text-[var(--gold-text)] hover:underline">
                      + Offer a service
                    </Link>
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Post as role">
                {postAsOptions.map((opt) => (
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
              required
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Share a menu photo, weekend special, service update, or event note…"
              className="w-full rounded-xl border border-line bg-input p-3 text-sm text-paper placeholder:text-muted focus:border-gold focus:outline-none"
            />

            <PhotoPicker
              label="Photo (optional)"
              value={imageUrl}
              onChange={setImageUrl}
              onBusyChange={setPhotoBusy}
            />

            <div className="grid grid-cols-1 gap-2">
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="City (e.g. Pretoria)"
                className="min-h-10 rounded-xl border border-line bg-input px-3 text-sm text-paper placeholder:text-muted focus:border-gold focus:outline-none"
              />
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={() => setComposeOpen(false)}
                className="inline-flex min-h-10 items-center rounded-xl border border-line bg-[var(--surface)] px-3.5 text-xs font-semibold text-paper"
              >
                Back
              </button>
              <div className="flex items-center gap-2">
                <Link
                  href="/posts?compose=1"
                  onClick={onClose}
                  className="text-xs font-semibold text-muted hover:text-paper"
                >
                  Full composer
                </Link>
                <button
                  type="submit"
                  disabled={busy || photoBusy}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-action px-4 text-sm font-semibold text-action-fg hover:bg-action-hover disabled:opacity-60"
                >
                  <Send className="size-4" aria-hidden="true" />
                  {busy ? "Publishing…" : signedIn ? "Publish" : "Sign in to post"}
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

/** Compact gold + Create trigger for desktop header or inline toolbars. */
export function CreateTriggerButton({
  onClick,
  compact = false,
}: {
  onClick: () => void;
  compact?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Create post, shop, or event"
      className={
        compact
          ? "inline-flex size-10 items-center justify-center rounded-full bg-gold text-ink shadow-md hover:bg-gold-hover"
          : "inline-flex min-h-9 items-center gap-1.5 rounded-full bg-gold px-3.5 text-xs font-semibold text-ink shadow-sm hover:bg-gold-hover"
      }
    >
      <Plus className="size-4 stroke-[2.5]" aria-hidden="true" />
      {!compact && <span>Create</span>}
    </button>
  );
}
