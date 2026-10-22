// Pure helpers for phoneless access (SMS tickets, printed tickets, named guests, box office). Unit-tested.

export type GuestInput = { fullName: string; idNumber?: string; phone?: string };

export function luhnOk(digits: string): boolean {
  let sum = 0;
  let dbl = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = digits.charCodeAt(i) - 48;
    if (dbl) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    dbl = !dbl;
  }
  return sum % 10 === 0;
}

/** Checks the "buy for someone else" form before it goes to the API (which checks it again). */
export function guestProblems(g: GuestInput): string[] {
  const out: string[] = [];
  const name = (g.fullName || "").trim().replace(/\s+/g, " ");
  if (name.length < 2 || name.length > 120) out.push("Add the guest's full name, as it is on their ID.");
  const id = (g.idNumber || "").replace(/\D/g, "");
  if (g.idNumber && g.idNumber.trim()) {
    if (id.length < 4 || id.length > 13) out.push("Enter the full 13-digit ID number or just the last 4 digits.");
    else if (id.length === 13 && !luhnOk(id)) out.push("That ID number does not look right. Check it, or enter only the last 4 digits.");
  }
  const phone = (g.phone || "").replace(/[^\d+]/g, "");
  if (g.phone && g.phone.trim() && phone.replace(/\D/g, "").length < 9) out.push("That phone number is too short.");
  return out;
}

/** What we tell the buyer we keep. POPIA: only the last 4 ID digits are stored. */
export function idPrivacyLine(idNumber?: string): string {
  const id = (idNumber || "").replace(/\D/g, "");
  if (!id) return "No ID added. The door will check the name only.";
  return `We keep only the last 4 digits (${id.slice(-4)}) so the door can match the guest's ID.`;
}

export function pdfPath(ticketId: string) {
  return `/api/v1/tickets/${ticketId}/pdf`;
}

export function bulkPdfPath(eventId: string) {
  return `/api/v1/organizer/events/${eventId}/tickets.pdf`;
}

export type ReconRow = { day: string; seller: string; cash: number; card: number; cashSales: number; cardSales: number; tickets: number };

export function reconCsv(rows: ReconRow[]): string {
  const safe = (v: unknown) => {
    let s = String(v ?? "");
    if (s && "=+-@".includes(s[0]) && !/^-?[0-9.]+$/.test(s)) s = "'" + s;
    return `"${s.replace(/"/g, '""')}"`;
  };
  const head = "day,seller,cash,card,cash_sales,card_sales,tickets";
  return [head, ...rows.map((r) => [r.day, r.seller, r.cash, r.card, r.cashSales, r.cardSales, r.tickets].map(safe).join(","))].join("\n") + "\n";
}

/** Download a binary (PDF) with the signed-in token; the browser saves it. */
export async function downloadWithToken(path: string, token: string | null, filename: string) {
  const res = await fetch(path, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error((data as { error?: string }).error || `Could not download (${res.status})`);
  }
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
