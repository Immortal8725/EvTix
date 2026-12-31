"use client";

import Link from "next/link";
import { useState } from "react";
import { Calendar, Check, MapPin, MessageCircle, Wallet, X } from "lucide-react";
import {
  bookingStatusLabel,
  bookingStatusPillClass,
  canProviderRespond,
  canRequesterCancel,
  formatBookingDate,
  formatBudgetZar,
  respondBookingRequest,
  type BookingRequestItem,
} from "@/lib/booking-requests";
import { WhatsAppAlertLink } from "@/components/whatsapp-alert-link";
import { bookingAlertMessage } from "@/lib/whatsapp";

function bookingThreadUrl(threadId?: string | null): string {
  const origin =
    typeof window !== "undefined" && window.location?.origin ? window.location.origin : "https://www.azantix.co.za";
  return origin + (threadId ? "/messages/" + encodeURIComponent(threadId) : "/messages");
}

type Props = {
  request: BookingRequestItem;
  showChatLink?: boolean;
  previewOnly?: boolean;
  onUpdated: (updated: BookingRequestItem) => void;
};

export function BookingRequestCard({
  request,
  showChatLink = false,
  previewOnly = false,
  onUpdated,
}: Props) {
  const [replyNote, setReplyNote] = useState("");
  const [showNoteInput, setShowNoteInput] = useState(false);
  const [busy, setBusy] = useState<"ACCEPTED" | "DECLINED" | "CANCELED" | null>(null);
  const [error, setError] = useState("");

  const isProviderActionable = canProviderRespond(request);
  const isRequesterActionable = canRequesterCancel(request);
  const peerLabel =
    request.direction === "INCOMING"
      ? request.requesterName || (request.requesterHandle ? "@" + request.requesterHandle : "Customer")
      : request.shopName || request.providerName || "Provider";

  async function handleAction(status: "ACCEPTED" | "DECLINED" | "CANCELED") {
    setError("");
    if (previewOnly) {
      onUpdated({
        ...request,
        status,
        providerNote: status !== "CANCELED" ? replyNote.trim() : request.providerNote,
        updatedAt: new Date().toISOString(),
      });
      setShowNoteInput(false);
      return;
    }

    setBusy(status);
    try {
      const res = await respondBookingRequest(request.id, {
        status,
        providerNote: status !== "CANCELED" ? replyNote.trim() : undefined,
      });
      onUpdated(res.request);
      setShowNoteInput(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update booking request.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <article className="rounded-2xl border border-line bg-card p-4 shadow-xs">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-muted">
            <span className="text-[var(--gold-text)]">
              {request.direction === "INCOMING" ? "Incoming quote" : "Your quote request"}
            </span>
            <span>·</span>
            <span className="truncate">{peerLabel}</span>
          </div>
          <h3 className="mt-1 text-sm font-bold text-paper">{request.serviceTitle}</h3>
          {request.shopName && request.direction === "INCOMING" && (
            <p className="text-xs text-muted">{request.shopName}</p>
          )}
        </div>

        <span
          className={
            "inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold " +
            bookingStatusPillClass(request.status)
          }
        >
          {bookingStatusLabel(request.status)}
        </span>
      </div>

      <div className="mt-2.5 flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-xs text-muted">
        {request.requestedDate && (
          <span className="inline-flex items-center gap-1 text-paper/90">
            <Calendar className="size-3.5 text-[var(--gold-text)]" aria-hidden="true" />
            {formatBookingDate(request.requestedDate)}
          </span>
        )}
        {request.city && (
          <span className="inline-flex items-center gap-1">
            <MapPin className="size-3.5 text-[var(--gold-text)]" aria-hidden="true" />
            {request.city}
          </span>
        )}
        {request.budgetCents != null && (
          <span className="inline-flex items-center gap-1 font-semibold text-paper">
            <Wallet className="size-3.5 text-[var(--gold-text)]" aria-hidden="true" />
            {formatBudgetZar(request.budgetCents)}
          </span>
        )}
      </div>

      {request.notes && (
        <p className="mt-2.5 rounded-xl border border-line/70 bg-[var(--surface)] px-3 py-2 text-xs text-paper/90">
          {request.notes}
        </p>
      )}

      {request.providerNote && (
        <p className="mt-2 rounded-xl border border-gold/30 bg-gold/10 px-3 py-2 text-xs text-paper">
          <span className="font-semibold text-[var(--gold-text)]">Provider note: </span>
          {request.providerNote}
        </p>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <WhatsAppAlertLink
          variant="outline"
          label="Ping on WhatsApp"
          text={bookingAlertMessage({
            serviceTitle: request.serviceTitle,
            shopName: request.shopName,
            requestedDateLabel: request.requestedDate ? formatBookingDate(request.requestedDate) : null,
            city: request.city,
            budgetLabel: request.budgetCents != null ? formatBudgetZar(request.budgetCents) : null,
            notes: request.notes,
            status: request.status,
            direction: request.direction,
            url: bookingThreadUrl(request.threadId),
          })}
        />
      </div>

      {error && (
        <p className="mt-2 text-xs font-medium text-[var(--danger)]">{error}</p>
      )}

      {isProviderActionable && (
        <div className="mt-3 space-y-2 border-t border-line pt-3">
          {showNoteInput ? (
            <input
              type="text"
              maxLength={500}
              value={replyNote}
              onChange={(e) => setReplyNote(e.target.value)}
              placeholder="Optional note (e.g. Available! Deposit secures the date)"
              className="min-h-9 w-full rounded-xl border border-line bg-input px-3 text-xs text-paper placeholder:text-muted focus:border-gold focus:outline-none"
            />
          ) : (
            <button
              type="button"
              onClick={() => setShowNoteInput(true)}
              className="text-[11px] font-semibold text-[var(--gold-text)] hover:underline"
            >
              + Add a short reply note
            </button>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => handleAction("ACCEPTED")}
              className="inline-flex min-h-9 flex-1 items-center justify-center gap-1.5 rounded-xl bg-action px-3.5 text-xs font-semibold text-action-fg hover:bg-action-hover disabled:opacity-50"
            >
              <Check className="size-3.5" aria-hidden="true" />
              {busy === "ACCEPTED" ? "Accepting…" : "Accept"}
            </button>
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => handleAction("DECLINED")}
              className="inline-flex min-h-9 flex-1 items-center justify-center gap-1.5 rounded-xl border border-line bg-[var(--surface)] px-3.5 text-xs font-semibold text-paper hover:border-[var(--danger)]/60 hover:text-[var(--danger)] disabled:opacity-50"
            >
              <X className="size-3.5" aria-hidden="true" />
              {busy === "DECLINED" ? "Declining…" : "Decline"}
            </button>
            {showChatLink && request.threadId && (
              <Link
                href={previewOnly ? "/messages/" + request.threadId + "?preview=sample" : "/messages/" + request.threadId}
                className="inline-flex min-h-9 items-center justify-center gap-1 rounded-xl border border-line bg-[var(--surface)] px-3 text-xs font-semibold text-paper hover:border-gold"
              >
                <MessageCircle className="size-3.5" aria-hidden="true" />
                Chat
              </Link>
            )}
          </div>
        </div>
      )}

      {!isProviderActionable && (isRequesterActionable || (showChatLink && request.threadId)) && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2.5">
          {showChatLink && request.threadId ? (
            <Link
              href={previewOnly ? "/messages/" + request.threadId + "?preview=sample" : "/messages/" + request.threadId}
              className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-line bg-[var(--surface)] px-3 text-xs font-semibold text-paper hover:border-gold"
            >
              <MessageCircle className="size-3.5 text-[var(--gold-text)]" aria-hidden="true" />
              Open chat
            </Link>
          ) : (
            <span />
          )}
          {isRequesterActionable && (
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => handleAction("CANCELED")}
              className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-line bg-[var(--surface)] px-3 text-xs font-semibold text-muted hover:border-[var(--danger)]/60 hover:text-[var(--danger)] disabled:opacity-50"
            >
              {busy === "CANCELED" ? "Cancelling…" : "Cancel request"}
            </button>
          )}
        </div>
      )}
    </article>
  );
}
