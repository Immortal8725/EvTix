"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { api, zar } from "@/lib/api";
import { Button, Field, Input, Select } from "@/components/ui";
import { previewPrice, saleEndsLabel, salePayload, saleProblems, type SaleForm } from "@/lib/sale";

type Sale = { onSale: boolean; salePrice: number | null; saleType: string; saleValue: number; saleStartsAt: string; saleEndsAt: string; saleCap?: number | null; saleUsed: number };
type Row = { id: string; name: string; basePrice: number; price: number; quantitySold?: number; quantityTotal?: number; sale?: Sale | null };
type Pricing = { id: string; demand: number; suggested: number; suggestedSale?: { discountType: "fixed" | "percent"; value: number } };
type Audience = { reach: number; canNotify: boolean; nextAllowedAt?: string | null };

function localInput(d: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function blankForm(suggest?: Pricing["suggestedSale"]): SaleForm {
  const end = new Date(Date.now() + 3 * 86_400_000);
  end.setHours(23, 59, 0, 0);
  return { discountType: suggest?.discountType || "percent", value: suggest ? String(Math.round(suggest.value)) : "", startsAt: "", endsAt: localInput(end), cap: "" };
}

/** Organiser sales: replaces the old "Apply suggested prices", which overwrote prices with no end and no "was" price. */
export function TicketSales({ eventId }: { eventId: string }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [pricing, setPricing] = useState<Record<string, Pricing>>({});
  const [audience, setAudience] = useState<Audience | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [form, setForm] = useState<SaleForm>(blankForm());
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const r = await api<{ events: { id: string; ticketTypes: Row[] }[] }>("/api/v1/organizer/events");
    setRows((r.events || []).find((e) => e.id === eventId)?.ticketTypes || []);
    api<{ types: Pricing[] }>(`/api/v1/organizer/events/${eventId}/pricing`)
      .then((d) => setPricing(Object.fromEntries((d.types || []).map((p) => [p.id, p]))))
      .catch(() => {});
    api<Audience>(`/api/v1/organizer/events/${eventId}/sale-audience`).then(setAudience).catch(() => {});
  }, [eventId]);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  async function start(row: Row) {
    const base = Number(row.basePrice ?? row.price);
    const problems = saleProblems(base, form);
    if (problems.length) return toast.error(problems[0]);
    setBusy(true);
    try {
      await api(`/api/v1/organizer/ticket-types/${row.id}/sale`, { method: "PUT", body: JSON.stringify(salePayload(form)) });
      toast.success(`Sale set on ${row.name}`);
      setEditing(null);
      await load();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function end(row: Row) {
    try {
      await api(`/api/v1/organizer/ticket-types/${row.id}/sale`, { method: "DELETE" });
      toast.success(`${row.name} is back to the normal price`);
      await load();
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  async function notify() {
    try {
      const r = await api<{ sent: number }>(`/api/v1/organizer/events/${eventId}/sale-notice`, { method: "POST" });
      toast.success(r.sent ? `Sent to ${r.sent} people` : "Nobody has opted in yet, so nothing was sent");
      await load();
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  if (!rows.length) return null;
  const anyOnSale = rows.some((r) => r.sale?.onSale);

  return (
    <div className="card space-y-4 p-5" data-testid="ticket-sales">
      <h2 className="font-display text-2xl">Sales</h2>
      <p className="text-sm text-paper/70">
        Run a time-limited sale on a ticket type. Explorers see the old price crossed out, and the normal price comes back on its own when the sale ends.
        People who already bought keep what they paid.
      </p>
      {rows.map((r) => {
        const base = Number(r.basePrice ?? r.price);
        const p = pricing[r.id];
        const sale = r.sale;
        const preview = editing === r.id ? previewPrice(base, form) : null;
        return (
          <div key={r.id} className="space-y-3 rounded-2xl border border-line p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-semibold">{r.name}</p>
                <p className="text-sm text-paper/70">
                  {zar(base)}
                  {p ? ` · ${p.demand}% sold` : ""}
                </p>
              </div>
              {sale ? (
                <div className="text-right text-sm">
                  <p className="text-gold">
                    {sale.onSale ? "On sale" : "Sale scheduled"}: <span className="line-through text-paper/70">{zar(base)}</span> {zar(sale.salePrice ?? base)}
                  </p>
                  <p className="text-paper/70">
                    {saleEndsLabel(sale.saleEndsAt)}
                    {sale.saleCap ? ` · ${sale.saleUsed}/${sale.saleCap} used` : ""}
                  </p>
                  <button className="text-ember underline" onClick={() => end(r)}>End sale now</button>
                </div>
              ) : (
                editing !== r.id && (
                  <Button
                    variant="ghost"
                    onClick={() => {
                      setForm(blankForm(p?.suggestedSale));
                      setEditing(r.id);
                    }}
                  >
                    Start a sale
                  </Button>
                )
              )}
            </div>
            {!sale && p?.suggestedSale && editing !== r.id && (
              <p className="text-xs text-paper/70">Selling slowly. Suggested: {zar(p.suggestedSale.value)} off for a few days.</p>
            )}
            {editing === r.id && (
              <div className="space-y-3" data-testid="sale-form">
                <div className="grid gap-3 md:grid-cols-2">
                  <Field label="Discount">
                    <Select value={form.discountType} onChange={(e) => setForm({ ...form, discountType: e.target.value as SaleForm["discountType"] })}>
                      <option value="percent">% off</option>
                      <option value="fixed">R off</option>
                    </Select>
                  </Field>
                  <Field label={form.discountType === "percent" ? "Percentage off" : "Rand off"}>
                    <Input inputMode="decimal" value={form.value} onChange={(e) => setForm({ ...form, value: e.target.value })} />
                  </Field>
                  <Field label="Starts (blank = now)">
                    <Input type="datetime-local" value={form.startsAt} onChange={(e) => setForm({ ...form, startsAt: e.target.value })} />
                  </Field>
                  <Field label="Ends">
                    <Input type="datetime-local" value={form.endsAt} onChange={(e) => setForm({ ...form, endsAt: e.target.value })} />
                  </Field>
                  <Field label="Only the first … tickets (optional)">
                    <Input inputMode="numeric" value={form.cap} onChange={(e) => setForm({ ...form, cap: e.target.value })} placeholder="No limit" />
                  </Field>
                </div>
                {preview != null && (
                  <p className="text-sm">
                    Explorers will see <span className="line-through text-paper/70">{zar(base)}</span> <span className="font-semibold text-gold">{zar(preview)}</span>
                  </p>
                )}
                <div className="flex gap-2">
                  <Button disabled={busy} onClick={() => start(r)}>Start sale</Button>
                  <Button variant="ghost" onClick={() => setEditing(null)}>Cancel</Button>
                </div>
              </div>
            )}
          </div>
        );
      })}
      {audience && (
        <div className="space-y-2 rounded-2xl border border-dashed border-line p-4 text-sm" data-testid="sale-notice">
          <p>
            <span className="font-semibold">{audience.reach}</span> {audience.reach === 1 ? "person has" : "people have"} opted in to WhatsApp updates
            (your followers and past explorers). We only show you the number.
          </p>
          {audience.canNotify ? (
            <Button variant="ghost" disabled={!anyOnSale || audience.reach === 0} onClick={notify}>
              Tell them about the sale
            </Button>
          ) : (
            <p className="text-paper/70">One sale message per event per week. Next one from {saleEndsLabel(audience.nextAllowedAt || "").replace("Sale ends ", "")}.</p>
          )}
          {!anyOnSale && <p className="text-xs text-paper/70">Start a sale first.</p>}
        </div>
      )}
    </div>
  );
}
