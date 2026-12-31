"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, Check, Copy, Users, UtensilsCrossed, X } from "lucide-react";
import { toast } from "sonner";
import { getToken } from "@/lib/api";
import { WhatsAppAlertLink } from "@/components/whatsapp-alert-link";
import { restaurantReservationMessage } from "@/lib/whatsapp";
import {
  buildInviteUrl,
  formatSeatSummary,
  respondToRsvp,
  POPIA_NOTICE,
  WAITLIST_MESSAGE,
  type RsvpDetailResponse,
} from "@/lib/rsvp";

export function RestaurantReservationModal({
  open,
  onClose,
  shopName,
  shopSlug,
  reservations,
  onBooked,
}: {
  open: boolean;
  onClose: () => void;
  shopName: string;
  shopSlug: string;
  reservations: RsvpDetailResponse;
  onBooked?: () => void;
}) {
  const router = useRouter();
  const [date, setDate] = useState("");
  const [time, setTime] = useState("19:00");
  const [partySize, setPartySize] = useState(2);
  const [selectedTableId, setSelectedTableId] = useState<string>(reservations.tables[0]?.id || "");
  const [complyingWithTheme, setComplyingWithTheme] = useState<boolean>(true);
  const [note, setNote] = useState("");
  const [showName, setShowName] = useState(true);
  const [busy, setBusy] = useState(false);
  const [confirmed, setConfirmed] = useState(false);

  if (!open) return null;

  const { gathering, tables } = reservations;
  const inviteUrl = buildInviteUrl(gathering.invitePath || `/rsvp/${gathering.slug}`);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!getToken()) {
      onClose();
      router.push(`/login?next=${encodeURIComponent(`/shops/${shopSlug}`)}`);
      return;
    }
    setBusy(true);
    try {
      const when = [date, time].filter(Boolean).join(" ").trim() || "Today";
      await respondToRsvp(gathering.id, {
        rsvpStatus: "GOING",
        complyingWithTheme: gathering.themeLabel ? complyingWithTheme : null,
        partySize,
        reservationTime: when,
        note: note.trim(),
        requestedTableId: selectedTableId || null,
        inviteCode: gathering.inviteCode || null,
        showNameToGuests: showName,
      });
      setConfirmed(true);
      toast.success(`Table request sent to ${shopName}!`);
      onBooked?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not send table reservation.");
    } finally {
      setBusy(false);
    }
  }

  async function copyTableInvite() {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      toast.success("Table link copied — share with friends so they can join your table!");
    } catch {
      toast.message(inviteUrl);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="reserve-table-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-3 sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-line bg-[var(--card-bg)] p-5 text-paper shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--gold-text)]">
              <UtensilsCrossed className="size-3.5" aria-hidden="true" />
              Table Reservation
            </p>
            <h2 id="reserve-table-title" className="font-display text-2xl text-paper">
              Reserve a table at {shopName}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close reservation modal"
            className="inline-flex size-9 items-center justify-center rounded-full bg-[var(--surface)] text-paper hover:border hover:border-gold"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        {confirmed ? (
          <div className="mt-5 space-y-4">
            <div className="flex items-start gap-3 rounded-2xl border border-action/40 bg-action/10 p-4">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-action text-action-fg">
                <Check className="size-4" aria-hidden="true" />
              </span>
              <div>
                <p className="text-sm font-semibold text-paper">Table request sent!</p>
                <p className="mt-0.5 text-xs text-muted">
                  {shopName} will confirm your table shortly. Invite friends to join your table with the link below.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={copyTableInvite}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-gold bg-gold/10 px-4 text-xs font-semibold text-[var(--gold-text)]"
              >
                <Copy className="size-3.5" aria-hidden="true" />
                Invite friends to your table
              </button>
              <WhatsAppAlertLink
                label="Share / Confirm on WhatsApp"
                className="min-h-10"
                text={restaurantReservationMessage({
                  venueName: shopName,
                  url: inviteUrl,
                  date,
                  time,
                  partySize,
                  tableName: tables.find((t) => t.id === selectedTableId)?.name ?? null,
                })}
              />
              <button
                type="button"
                onClick={() => {
                  setConfirmed(false);
                  onClose();
                }}
                className="inline-flex min-h-10 items-center rounded-full bg-action px-5 text-xs font-semibold text-action-fg"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            <div className="grid grid-cols-3 gap-2.5">
              <label className="block space-y-1">
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-muted">
                  <CalendarDays className="size-3.5" aria-hidden="true" />
                  Date
                </span>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full rounded-xl border border-line bg-[var(--surface)] px-2.5 py-2 text-sm text-paper focus:border-gold focus:outline-none"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-muted">Time</span>
                <input
                  type="time"
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                  className="w-full rounded-xl border border-line bg-[var(--surface)] px-2.5 py-2 text-sm text-paper focus:border-gold focus:outline-none"
                />
              </label>
              <label className="block space-y-1">
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-muted">
                  <Users className="size-3.5" aria-hidden="true" />
                  Guests
                </span>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={partySize}
                  onChange={(e) => setPartySize(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full rounded-xl border border-line bg-[var(--surface)] px-2.5 py-2 text-center text-sm text-paper focus:border-gold focus:outline-none"
                />
              </label>
            </div>

            {tables.length > 0 && (
              <div className="space-y-2">
                <span className="block text-xs font-semibold text-paper">Preferred table (optional)</span>
                <div className="grid gap-2 sm:grid-cols-2">
                  {tables.map((t) => {
                    const selected = selectedTableId === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setSelectedTableId(selected ? "" : t.id)}
                        className={
                          "rounded-xl border p-3 text-left transition-colors " +
                          (selected
                            ? "border-gold bg-gold/10"
                            : "border-line bg-[var(--surface)] hover:border-gold/50")
                        }
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-paper">{t.name}</span>
                          {t.friendsHereCount > 0 && (
                            <span className="rounded-full bg-gold px-2 py-0.5 text-[10px] font-semibold text-ink">
                              {t.friendsHereCount} friend{t.friendsHereCount === 1 ? "" : "s"}
                            </span>
                          )}
                        </div>
                        <span className="mt-0.5 block text-[11px] text-muted">
                          {formatSeatSummary(t.seatedSeats, t.capacity)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {gathering.themeLabel && (
              <div className="space-y-1.5 rounded-xl border border-gold/30 bg-[var(--surface)] p-3">
                <p className="text-xs font-semibold text-paper">
                  Theme night: <span className="text-[var(--gold-text)]">{gathering.themeLabel}</span> — following the theme?
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setComplyingWithTheme(true)}
                    className={
                      "min-h-9 rounded-lg border text-xs font-semibold " +
                      (complyingWithTheme ? "border-action bg-action text-action-fg" : "border-line text-paper")
                    }
                  >
                    Dressing to theme
                  </button>
                  <button
                    type="button"
                    onClick={() => setComplyingWithTheme(false)}
                    className={
                      "min-h-9 rounded-lg border text-xs font-semibold " +
                      (!complyingWithTheme ? "border-gold bg-gold text-ink" : "border-line text-paper")
                    }
                  >
                    Doing my own thing
                  </button>
                </div>
              </div>
            )}

            <label className="flex items-start gap-2 rounded-xl border border-line bg-[var(--surface)] p-3 text-sm text-paper">
              <input
                type="checkbox"
                checked={showName}
                onChange={(e) => setShowName(e.target.checked)}
                className="mt-0.5 accent-[var(--gold)]"
              />
              <span>
                <span className="block text-xs font-semibold">Show my name &amp; table to other guests</span>
                <span className="mt-0.5 block text-xs text-muted">{POPIA_NOTICE}</span>
              </span>
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-muted">Note (optional)</span>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Birthday table, patio preference, allergies…"
                className="w-full rounded-xl border border-line bg-[var(--surface)] px-3 py-2 text-sm text-paper placeholder:text-muted focus:border-gold focus:outline-none"
              />
            </label>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={copyTableInvite}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-line bg-[var(--surface)] px-3.5 text-xs font-semibold text-paper hover:border-gold"
              >
                <Copy className="size-3.5" aria-hidden="true" />
                Share table link
              </button>
              <button
                type="submit"
                disabled={busy}
                className="inline-flex min-h-11 items-center rounded-full bg-action px-6 text-sm font-semibold text-action-fg disabled:opacity-60"
              >
                {busy ? "Booking…" : "Request table"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
