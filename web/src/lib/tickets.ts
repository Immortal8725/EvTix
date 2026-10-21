/** The ticket-type standard shared with the app and the API: name, price (0 = free), quantity, description, max per order, students only. */
export type TicketDraft = {
  id?: string;
  name: string;
  price: string;
  quantity: string;
  description: string;
  maxPerOrder: string;
  studentOnly: boolean;
  /** Tickets already sold or held (edit only); quantity can't drop below this. */
  taken?: number;
  removed?: boolean;
};

export function blankTicket(name = "General"): TicketDraft {
  return { name, price: "", quantity: "", description: "", maxPerOrder: "10", studentOnly: false };
}

type ApiTicket = {
  id: string;
  name: string;
  price: number | string;
  basePrice?: number | string;
  quantityTotal?: number;
  quantitySold?: number;
  quantityHeld?: number;
  description?: string | null;
  maxPerOrder?: number;
  studentOnly?: boolean;
};

export function fromApi(t: ApiTicket): TicketDraft {
  return {
    id: t.id,
    name: t.name || "",
    // The normal price, never the sale price (saving the edit form must not lock a sale in).
    price: String(t.basePrice ?? t.price ?? ""),
    quantity: String(t.quantityTotal ?? ""),
    description: t.description || "",
    maxPerOrder: String(t.maxPerOrder ?? 10),
    studentOnly: !!t.studentOnly,
    taken: (t.quantitySold || 0) + (t.quantityHeld || 0),
  };
}

const num = (s: string) => (s.trim() === "" ? NaN : Number(s.trim()));

/** Problems to fix before saving, in plain words. Empty means good to go. */
export function ticketProblems(tickets: TicketDraft[]): string[] {
  const live = tickets.filter((t) => !t.removed);
  const out: string[] = [];
  if (live.length === 0) out.push("Add at least one ticket type");
  tickets.forEach((t, i) => {
    if (t.removed) return;
    const n = `Ticket ${i + 1}`;
    if (!t.name.trim()) out.push(`${n} needs a name`);
    const p = num(t.price);
    if (Number.isNaN(p) || p < 0) out.push(`${n} needs a price (0 for free)`);
    const q = num(t.quantity);
    if (!Number.isInteger(q) || q < 1) out.push(`${n} needs a quantity of at least 1`);
    else if (t.taken && q < t.taken) out.push(`${n} can't go below the ${t.taken} already sold`);
    const m = num(t.maxPerOrder);
    if (!Number.isInteger(m) || m < 1 || m > 50) out.push(`${n} needs a max per order between 1 and 50`);
  });
  return out;
}

/** The API payload. Removed tickets that exist go back as { id, active: false }; removed new ones are dropped. */
export function toPayload(tickets: TicketDraft[]) {
  return tickets
    .filter((t) => !(t.removed && !t.id))
    .map((t) =>
      t.removed
        ? { id: t.id, active: false }
        : {
            ...(t.id ? { id: t.id } : {}),
            name: t.name.trim(),
            price: Number(t.price),
            quantity: Number(t.quantity),
            description: t.description.trim(),
            maxPerOrder: Number(t.maxPerOrder),
            studentOnly: t.studentOnly,
          },
    );
}
