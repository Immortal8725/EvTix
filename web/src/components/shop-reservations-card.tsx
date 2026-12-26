"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Copy, ExternalLink, Plus, Trash2, UtensilsCrossed } from "lucide-react";
import { toast } from "sonner";
import {
  buildInviteUrl,
  createRsvpGathering,
  DEFAULT_RESTAURANT_TABLES,
  fetchShopReservations,
  type RsvpShopResponse,
  type RsvpTableSpec,
} from "@/lib/rsvp";

export function ShopReservationsCard({
  shopId,
  shopName,
  shopCity,
}: {
  shopId: string;
  shopName: string;
  shopCity?: string | null;
}) {
  const [state, setState] = useState<RsvpShopResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [tables, setTables] = useState<RsvpTableSpec[]>(DEFAULT_RESTAURANT_TABLES);
  const [themeLabel, setThemeLabel] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchShopReservations(shopId)
      .then((res) => {
        if (active) setState(res);
      })
      .catch(() => {
        if (active) setState({ enabled: false });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [shopId]);

  async function enableReservations() {
    setSaving(true);
    try {
      const created = await createRsvpGathering({
        kind: "RESTAURANT",
        shopId,
        title: `${shopName} Table Reservations`,
        venueName: shopName,
        city: shopCity || "",
        themeLabel: themeLabel.trim(),
        visibility: "PUBLIC",
        initialTables: tables.filter((t) => t.name.trim()),
      });
      setState({ enabled: true, ...created });
      toast.success("Table Reservations enabled! Diners can now reserve tables on your storefront.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not enable table reservations.");
    } finally {
      setSaving(false);
    }
  }

  async function copyBookingLink(invitePath?: string | null) {
    const url = buildInviteUrl(invitePath);
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Reservation link copied!");
    } catch {
      toast.message(url);
    }
  }

  if (loading) {
    return <div className="h-28 animate-pulse rounded-2xl border border-line bg-card" />;
  }

  if (state && state.enabled) {
    const { gathering, tables: liveTables, stats } = state;
    return (
      <section className="space-y-3 rounded-2xl border border-gold/40 bg-card p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--gold-text)]">
              <UtensilsCrossed className="size-3.5" aria-hidden="true" />
              Table Reservations Active
            </p>
            <h3 className="mt-0.5 font-display text-xl text-paper">{gathering.title}</h3>
            <p className="mt-1 text-xs text-muted">
              {liveTables.length} table{liveTables.length === 1 ? "" : "s"} · {stats.goingCount} guest{stats.goingCount === 1 ? "" : "s"} booked
              {stats.pendingRequestsCount > 0 ? ` · ${stats.pendingRequestsCount} pending request${stats.pendingRequestsCount === 1 ? "" : "s"}` : ""}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href={`/rsvp/${encodeURIComponent(gathering.slug)}`}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-action px-4 text-xs font-semibold text-action-fg"
            >
              Manage bookings &amp; tables
              <ExternalLink className="size-3.5" aria-hidden="true" />
            </Link>
            <button
              type="button"
              onClick={() => copyBookingLink(gathering.invitePath)}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-line bg-[var(--surface)] px-3.5 text-xs font-semibold text-paper hover:border-gold"
            >
              <Copy className="size-3.5" aria-hidden="true" />
              Copy link
            </button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="space-y-4 rounded-2xl border border-line bg-card p-5">
      <div>
        <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--gold-text)]">
          <UtensilsCrossed className="size-3.5" aria-hidden="true" />
          Restaurants, Lounges &amp; Shisanyamas
        </p>
        <h3 className="mt-0.5 font-display text-xl text-paper">Enable Table Reservations</h3>
        <p className="mt-1 text-xs text-muted">
          Let diners pick a date, time, party size, and table right from your storefront — and invite friends to join their table.
        </p>
      </div>

      <div className="space-y-2">
        {tables.map((t, i) => (
          <div key={i} className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-[var(--surface)] p-2">
            <input
              type="text"
              value={t.name}
              onChange={(e) => setTables((prev) => prev.map((row, idx) => (idx === i ? { ...row, name: e.target.value } : row)))}
              placeholder="Table / booth name"
              className="min-w-0 flex-1 rounded-lg border border-line bg-[var(--card-bg)] px-3 py-1.5 text-xs text-paper focus:border-gold focus:outline-none"
            />
            <input
              type="number"
              min={1}
              max={50}
              value={t.capacity}
              onChange={(e) =>
                setTables((prev) =>
                  prev.map((row, idx) => (idx === i ? { ...row, capacity: Math.max(1, Number(e.target.value) || 1) } : row)),
                )
              }
              aria-label="Seats"
              className="w-16 rounded-lg border border-line bg-[var(--card-bg)] px-2 py-1.5 text-center text-xs text-paper focus:border-gold focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setTables((prev) => prev.filter((_, idx) => idx !== i))}
              aria-label="Remove table"
              className="inline-flex size-8 items-center justify-center rounded-lg border border-line text-muted hover:text-paper"
            >
              <Trash2 className="size-3.5" aria-hidden="true" />
            </button>
          </div>
        ))}
        <button
          type="button"
          onClick={() => setTables((prev) => [...prev, { name: `Table ${prev.length + 1}`, capacity: 4 }])}
          className="inline-flex min-h-8 items-center gap-1 rounded-full border border-line bg-[var(--surface)] px-3 text-xs font-semibold text-paper hover:border-gold"
        >
          <Plus className="size-3.5" aria-hidden="true" />
          Add table
        </button>
      </div>

      <label className="block space-y-1">
        <span className="text-xs font-semibold text-muted">Optional theme night / dress code</span>
        <input
          type="text"
          value={themeLabel}
          onChange={(e) => setThemeLabel(e.target.value)}
          placeholder="e.g. Smart Casual or All-White Sunday Lunch"
          className="w-full rounded-xl border border-line bg-[var(--surface)] px-3 py-2 text-xs text-paper placeholder:text-muted focus:border-gold focus:outline-none"
        />
      </label>

      <button
        type="button"
        disabled={saving}
        onClick={enableReservations}
        className="inline-flex min-h-10 items-center gap-2 rounded-full bg-action px-5 text-xs font-semibold text-action-fg disabled:opacity-60"
      >
        <UtensilsCrossed className="size-3.5" aria-hidden="true" />
        {saving ? "Enabling…" : "Enable Table Reservations"}
      </button>
    </section>
  );
}
