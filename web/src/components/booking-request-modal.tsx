"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Calendar, CheckCircle2, MapPin, MessageCircle, Sparkles, X } from "lucide-react";
import { getToken } from "@/lib/api";
import { WhatsAppAlertLink } from "@/components/whatsapp-alert-link";
import { bookingAlertMessage } from "@/lib/whatsapp";
import {
  createBookingRequest,
  formatBookingDate,
  formatBudgetZar,
  parseRandsToCents,
} from "@/lib/booking-requests";
import { formatZar, type ShopItem, type ShopSummary } from "@/lib/shops";

type Props = {
  open: boolean;
  shop: ShopSummary;
  items: ShopItem[];
  initialItem?: ShopItem | null;
  previewOnly?: boolean;
  onClose: () => void;
};

export function BookingRequestModal({
  open,
  shop,
  items,
  initialItem,
  previewOnly = false,
  onClose,
}: Props) {
  const [selectedItemId, setSelectedItemId] = useState<string>("");
  const [serviceTitle, setServiceTitle] = useState("");
  const [requestedDate, setRequestedDate] = useState("");
  const [city, setCity] = useState(shop.city || "");
  const [budgetText, setBudgetText] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [sentThreadId, setSentThreadId] = useState<string | null>(null);
  const [sentSuccess, setSentSuccess] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError("");
    setSentSuccess(false);
    setSentThreadId(null);
    setCity(shop.city || "");
    if (initialItem) {
      setSelectedItemId(initialItem.id);
      setServiceTitle(initialItem.name);
      setBudgetText(initialItem.priceCents > 0 ? String(Math.round(initialItem.priceCents / 100)) : "");
    } else if (items.length > 0) {
      setSelectedItemId(items[0].id);
      setServiceTitle(items[0].name);
      setBudgetText(items[0].priceCents > 0 ? String(Math.round(items[0].priceCents / 100)) : "");
    } else {
      setSelectedItemId("custom");
      setServiceTitle("");
      setBudgetText("");
    }
    setRequestedDate("");
    setNotes("");
  }, [open, initialItem, items, shop.city]);

  if (!open) return null;

  function handleSelectItem(value: string) {
    setSelectedItemId(value);
    if (value === "custom") {
      setServiceTitle("");
      return;
    }
    const found = items.find((i) => i.id === value);
    if (found) {
      setServiceTitle(found.name);
      if (found.priceCents > 0) {
        setBudgetText(String(Math.round(found.priceCents / 100)));
      }
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    const trimmedTitle = serviceTitle.trim();
    if (!trimmedTitle) {
      setError("Please choose a service or enter a short title.");
      return;
    }
    const budgetCents = budgetText.trim() ? parseRandsToCents(budgetText) : null;
    if (budgetText.trim() && budgetCents === null) {
      setError("Enter a valid Rand amount for your budget (e.g. 2500).");
      return;
    }

    if (previewOnly) {
      setSentThreadId("t1");
      setSentSuccess(true);
      return;
    }

    if (!getToken()) {
      setError("Please sign in to send a quote request.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await createBookingRequest({
        shopId: shop.id,
        itemId: selectedItemId && selectedItemId !== "custom" ? selectedItemId : null,
        serviceTitle: trimmedTitle,
        requestedDate: requestedDate.trim() || null,
        city: city.trim(),
        budgetCents,
        notes: notes.trim(),
      });
      setSentThreadId(res.threadId ?? res.request?.threadId ?? null);
      setSentSuccess(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send quote request.");
    } finally {
      setSubmitting(false);
    }
  }

  const signedOut = !previewOnly && !getToken();

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="booking-quote-modal-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-3 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-line bg-card shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--gold-text)]">
              <Sparkles className="size-3.5" aria-hidden="true" />
              <span>Booking &amp; Quote Request</span>
            </div>
            <h2 id="booking-quote-modal-title" className="mt-0.5 truncate font-display text-xl text-paper">
              {shop.name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close quote request modal"
            className="inline-flex size-8 shrink-0 items-center justify-center rounded-full border border-line bg-[var(--surface)] text-muted hover:border-gold hover:text-paper"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        {sentSuccess ? (
          <div className="space-y-4 p-5 text-center">
            <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-[#059669]/15 text-[#059669] dark:text-[#34d399]">
              <CheckCircle2 className="size-6" aria-hidden="true" />
            </div>
            <div>
              <h3 className="text-base font-bold text-paper">Quote request sent!</h3>
              <p className="mt-1 text-sm text-muted">
                We sent your request for <span className="font-semibold text-paper">{serviceTitle}</span> to{" "}
                <span className="font-semibold text-paper">{shop.name}</span>. You can track their reply right inside
                Messages.
              </p>
            </div>
            <div className="flex flex-col gap-2 pt-1 sm:flex-row">
              <Link
                href={
                  previewOnly
                    ? "/messages/t1?preview=sample"
                    : sentThreadId
                      ? "/messages/" + encodeURIComponent(sentThreadId)
                      : "/messages"
                }
                onClick={onClose}
                className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-action px-4 text-sm font-semibold text-action-fg hover:bg-action-hover"
              >
                <MessageCircle className="size-4" aria-hidden="true" />
                View in Messages
              </Link>
              <WhatsAppAlertLink
                label="Ping on WhatsApp"
                className="min-h-11 flex-1 !rounded-xl text-sm"
                text={bookingAlertMessage({
                  serviceTitle,
                  shopName: shop.name,
                  requestedDateLabel: requestedDate ? formatBookingDate(requestedDate) : null,
                  city,
                  budgetLabel: budgetText ? `R${budgetText}` : null,
                  notes,
                  direction: "OUTGOING",
                  url:
                    (typeof window !== "undefined" && window.location?.origin ? window.location.origin : "https://www.azantix.co.za") +
                    (sentThreadId ? "/messages/" + encodeURIComponent(sentThreadId) : "/messages"),
                })}
              />
              <button
                type="button"
                onClick={onClose}
                className="inline-flex min-h-11 items-center justify-center rounded-xl border border-line bg-[var(--surface)] px-4 text-sm font-semibold text-paper hover:border-gold"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3.5 p-5">
            {signedOut && (
              <div className="rounded-xl border border-gold/40 bg-gold/10 px-3.5 py-2.5 text-xs text-paper">
                <Link
                  href={"/login?next=" + encodeURIComponent("/shops/" + shop.slug)}
                  className="font-semibold text-[var(--gold-text)] underline"
                >
                  Sign in
                </Link>{" "}
                to send a booking or quote request straight to {shop.name}&apos;s inbox.
              </div>
            )}

            {items.length > 0 && (
              <div>
                <label htmlFor="quote-service-select" className="block text-xs font-semibold text-paper">
                  Service or package
                </label>
                <select
                  id="quote-service-select"
                  value={selectedItemId}
                  onChange={(e) => handleSelectItem(e.target.value)}
                  className="mt-1 min-h-10 w-full rounded-xl border border-line bg-input px-3 text-sm text-paper focus:border-gold focus:outline-none"
                >
                  {items.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name} ({formatZar(item.priceCents)})
                    </option>
                  ))}
                  <option value="custom">Custom request…</option>
                </select>
              </div>
            )}

            {(items.length === 0 || selectedItemId === "custom") && (
              <div>
                <label htmlFor="quote-service-title" className="block text-xs font-semibold text-paper">
                  What do you need?
                </label>
                <input
                  id="quote-service-title"
                  type="text"
                  required
                  maxLength={140}
                  value={serviceTitle}
                  onChange={(e) => setServiceTitle(e.target.value)}
                  placeholder="e.g. Full-day wedding photography, DJ set, catering for 50"
                  className="mt-1 min-h-10 w-full rounded-xl border border-line bg-input px-3 text-sm text-paper placeholder:text-muted focus:border-gold focus:outline-none"
                />
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="quote-date" className="flex items-center gap-1 text-xs font-semibold text-paper">
                  <Calendar className="size-3.5 text-[var(--gold-text)]" aria-hidden="true" />
                  Preferred date
                </label>
                <input
                  id="quote-date"
                  type="date"
                  value={requestedDate}
                  onChange={(e) => setRequestedDate(e.target.value)}
                  className="mt-1 min-h-10 w-full rounded-xl border border-line bg-input px-3 text-sm text-paper focus:border-gold focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="quote-city" className="flex items-center gap-1 text-xs font-semibold text-paper">
                  <MapPin className="size-3.5 text-[var(--gold-text)]" aria-hidden="true" />
                  City / area
                </label>
                <input
                  id="quote-city"
                  type="text"
                  maxLength={80}
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="e.g. Johannesburg"
                  className="mt-1 min-h-10 w-full rounded-xl border border-line bg-input px-3 text-sm text-paper placeholder:text-muted focus:border-gold focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="quote-budget" className="block text-xs font-semibold text-paper">
                Estimated budget (optional, Rands)
              </label>
              <div className="mt-1 flex items-center rounded-xl border border-line bg-input px-3 focus-within:border-gold">
                <span className="text-sm font-semibold text-muted">R</span>
                <input
                  id="quote-budget"
                  type="text"
                  inputMode="decimal"
                  value={budgetText}
                  onChange={(e) => setBudgetText(e.target.value)}
                  placeholder="e.g. 3500"
                  className="min-h-10 w-full bg-transparent pl-2 text-sm text-paper placeholder:text-muted focus:outline-none"
                />
              </div>
              {budgetText.trim() && parseRandsToCents(budgetText) !== null && (
                <p className="mt-1 text-[11px] text-muted">
                  Budget shown to provider: {formatBudgetZar(parseRandsToCents(budgetText))}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="quote-notes" className="block text-xs font-semibold text-paper">
                Details &amp; notes
              </label>
              <textarea
                id="quote-notes"
                rows={3}
                maxLength={1000}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Share guest count, venue, start time, or any special requests…"
                className="mt-1 w-full rounded-xl border border-line bg-input px-3 py-2 text-sm text-paper placeholder:text-muted focus:border-gold focus:outline-none"
              />
            </div>

            {error && (
              <p className="rounded-xl border border-[var(--danger)]/40 bg-[var(--danger)]/10 px-3 py-2 text-xs font-medium text-[var(--danger)]">
                {error}
              </p>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="inline-flex min-h-10 items-center justify-center rounded-xl border border-line bg-[var(--surface)] px-4 text-sm font-semibold text-paper hover:border-gold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting || signedOut}
                className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl bg-action px-4 text-sm font-semibold text-action-fg hover:bg-action-hover disabled:opacity-50"
              >
                <Calendar className="size-4" aria-hidden="true" />
                {submitting ? "Sending…" : "Send quote request"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
