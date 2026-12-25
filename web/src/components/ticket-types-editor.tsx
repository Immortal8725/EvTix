"use client";

import { Button, Field, Input } from "@/components/ui";
import { blankTicket, type TicketDraft } from "@/lib/tickets";

/** Same layout as the app's ticket step: one card per ticket, labelled fields, add and remove. */
export function TicketTypesEditor({ tickets, onChange }: { tickets: TicketDraft[]; onChange: (t: TicketDraft[]) => void }) {
  function set(i: number, patch: Partial<TicketDraft>) {
    const next = [...tickets];
    next[i] = { ...next[i], ...patch };
    onChange(next);
  }
  function remove(i: number) {
    if (tickets[i].id) set(i, { removed: true });
    else onChange(tickets.filter((_, j) => j !== i));
  }
  const live = tickets.filter((t) => !t.removed).length;
  return (
    <div className="space-y-3" data-testid="ticket-types">
      <h2 className="font-display text-2xl">Ticket types</h2>
      <p className="text-sm text-paper/70">Use 0 for a free ticket. Explorers see the description under the ticket name.</p>
      {tickets.map((t, i) =>
        t.removed ? (
          <div key={t.id || i} className="flex items-center justify-between rounded-2xl border border-dashed border-line p-3 text-sm text-paper/70">
            <span>{t.name || `Ticket ${i + 1}`} is off sale once you save. Tickets already sold stay valid.</span>
            <Button variant="ghost" onClick={() => set(i, { removed: false })}>Undo</Button>
          </div>
        ) : (
          <div key={t.id || i} className="space-y-3 rounded-2xl border border-line p-4">
            <div className="flex items-center justify-between">
              <span className="font-semibold">Ticket {i + 1}</span>
              {live > 1 && (
                <button type="button" className="text-sm text-ember" onClick={() => remove(i)} aria-label={`Remove ticket ${i + 1}`}>
                  Remove
                </button>
              )}
            </div>
            <Field label="Name">
              <Input value={t.name} onChange={(e) => set(i, { name: e.target.value })} placeholder="e.g. General, VIP, Early Bird" />
            </Field>
            <div className="grid gap-3 md:grid-cols-2">
              <Field label="Price (R)">
                <Input inputMode="decimal" value={t.price} onChange={(e) => set(i, { price: e.target.value })} placeholder="0 for free" />
              </Field>
              <Field label={t.taken ? `Quantity (${t.taken} sold)` : "Quantity"}>
                <Input inputMode="numeric" value={t.quantity} onChange={(e) => set(i, { quantity: e.target.value })} />
              </Field>
            </div>
            <Field label="Description">
              <Input value={t.description} onChange={(e) => set(i, { description: e.target.value })} placeholder="What this ticket includes" />
            </Field>
            <div className="grid items-end gap-3 md:grid-cols-2">
              <Field label="Max per order">
                <Input inputMode="numeric" value={t.maxPerOrder} onChange={(e) => set(i, { maxPerOrder: e.target.value })} />
              </Field>
              <label className="flex items-center gap-2 pb-2.5 text-sm">
                <input type="checkbox" checked={t.studentOnly} onChange={(e) => set(i, { studentOnly: e.target.checked })} />
                Students only
              </label>
            </div>
          </div>
        ),
      )}
      <Button variant="ghost" onClick={() => onChange([...tickets, blankTicket("")])}>Add another ticket type</Button>
    </div>
  );
}
