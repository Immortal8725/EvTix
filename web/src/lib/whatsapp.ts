/**
 * One-tap WhatsApp alert & confirmation links.
 * Uses WhatsApp's official click-to-chat URLs (https://wa.me/...) so no paid API key is needed.
 * When a phone number is missing or not a valid South African number, the link opens WhatsApp's
 * contact picker instead (https://wa.me/?text=...), so the button always works.
 */

/** Digits-only E.164 South African number without the leading "+", e.g. "27821234567". Null when invalid. */
export function normaliseSaPhone(raw: string | null | undefined): string | null {
  if (raw == null) return null;
  let s = String(raw).trim();
  if (!s) return null;
  // Allow common separators only.
  if (!/^[+\d\s\-().]+$/.test(s)) return null;
  const hadPlus = s.startsWith("+");
  s = s.replace(/\D/g, "");
  if (!s) return null;
  if (s.startsWith("00")) s = s.slice(2);
  else if (!hadPlus && s.startsWith("0")) s = "27" + s.slice(1);
  // Local 9-digit form without the leading 0, e.g. 82 123 4567.
  if (s.length === 9 && /^[1-8]/.test(s) && !s.startsWith("27")) s = "27" + s;
  // 27 + 9 digits, first digit of the national number 1-8.
  if (!/^27[1-8]\d{8}$/.test(s)) return null;
  return s;
}

/** wa.me link to a specific number, or the contact picker when the number is missing/invalid. */
export function whatsAppLink(text: string, phone?: string | null): string {
  const e164 = normaliseSaPhone(phone);
  const encoded = encodeURIComponent(text ?? "");
  return e164 ? `https://wa.me/${e164}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

function clean(value: string | null | undefined): string {
  return (value ?? "").trim();
}

function joinLines(lines: (string | null | undefined)[]): string {
  return lines.filter((l): l is string => !!l && l.trim().length > 0).join("\n");
}

function place(venue?: string | null, city?: string | null): string {
  const parts = [clean(venue), clean(city)].filter(Boolean);
  return parts.length ? `\u{1F4CD} ${parts.join(", ")}` : "";
}

export type RsvpInviteInput = {
  title: string;
  url: string;
  eventDateLabel?: string | null;
  venueName?: string | null;
  city?: string | null;
  themeLabel?: string | null;
  hostName?: string | null;
  kind?: string | null;
};

/** Host invite: pre-filled invite message with the RSVP link, date and venue. */
export function rsvpInviteMessage(input: RsvpInviteInput): string {
  const restaurant = input.kind === "RESTAURANT";
  const host = clean(input.hostName);
  return joinLines([
    restaurant
      ? `You're invited to reserve a table at ${clean(input.title)}!`
      : `${host ? `${host} invites you` : "You're invited"} to ${clean(input.title)}!`,
    clean(input.eventDateLabel) ? `When: ${clean(input.eventDateLabel)}` : "",
    place(input.venueName, input.city),
    clean(input.themeLabel) ? `Theme: ${clean(input.themeLabel)}` : "",
    `${restaurant ? "Reserve & pick a table" : "RSVP & pick your table"}: ${clean(input.url)}`,
    "Sent via Azantix",
  ]);
}

export type TableConfirmationInput = {
  title: string;
  url: string;
  tableName?: string | null;
  status?: string | null;
  partySize?: number | null;
  eventDateLabel?: string | null;
  reservationTime?: string | null;
  venueName?: string | null;
  city?: string | null;
  kind?: string | null;
};

/** Guest/host table confirmation to share on WhatsApp. */
export function tableConfirmationMessage(input: TableConfirmationInput): string {
  const restaurant = input.kind === "RESTAURANT";
  const status = clean(input.status).toUpperCase();
  const table = clean(input.tableName);
  const headline = table
    ? `Table confirmed: ${table} at ${clean(input.title)}`
    : status === "WAITLIST"
      ? `I'm on the waitlist for ${clean(input.title)}.`
      : status === "MAYBE"
        ? `I might make it to ${clean(input.title)}.`
        : restaurant
          ? `Table request sent for ${clean(input.title)}`
          : `I'm going to ${clean(input.title)}!`;
  const when = clean(input.reservationTime) || clean(input.eventDateLabel);
  const size = input.partySize && input.partySize > 0 ? input.partySize : null;
  return joinLines([
    headline,
    when ? `When: ${when}` : "",
    place(input.venueName, input.city),
    size ? `Party of ${size}` : "",
    `Details: ${clean(input.url)}`,
    "Sent via Azantix",
  ]);
}

export type BookingAlertInput = {
  serviceTitle: string;
  shopName?: string | null;
  requestedDateLabel?: string | null;
  city?: string | null;
  budgetLabel?: string | null;
  notes?: string | null;
  status?: string | null;
  direction?: "INCOMING" | "OUTGOING" | string | null;
  url?: string | null;
};

/** Service booking / quote request summary for a one-tap WhatsApp ping. */
export function bookingAlertMessage(input: BookingAlertInput): string {
  const status = clean(input.status).toUpperCase();
  const incoming = input.direction === "INCOMING";
  const service = clean(input.serviceTitle) || "a service";
  const shop = clean(input.shopName);
  let headline: string;
  if (status === "ACCEPTED") headline = incoming ? `I've accepted your quote request for ${service}.` : `Your quote for ${service} was accepted.`;
  else if (status === "DECLINED") headline = `Update on the quote request for ${service}: declined.`;
  else if (status === "CANCELED" || status === "CANCELLED") headline = `The quote request for ${service} was cancelled.`;
  else headline = incoming ? `Hi! About your quote request for ${service} on Azantix:` : `Hi${shop ? ` ${shop}` : ""}! Following up on my quote request for ${service}:`;
  const notes = clean(input.notes);
  return joinLines([
    headline,
    `Service: ${service}`,
    clean(input.requestedDateLabel) ? `When: ${clean(input.requestedDateLabel)}` : "",
    clean(input.city) ? `Where: ${clean(input.city)}` : "",
    clean(input.budgetLabel) ? `Budget: ${clean(input.budgetLabel)}` : "",
    notes ? `Notes: ${notes.length > 200 ? notes.slice(0, 199) + "\u2026" : notes}` : "",
    clean(input.url) ? `View: ${clean(input.url)}` : "",
    "Sent via Azantix",
  ]);
}

export type RestaurantReservationInput = {
  venueName: string;
  url: string;
  date?: string | null;
  time?: string | null;
  partySize?: number | null;
  tableName?: string | null;
};

/** Restaurant table reservation confirmation to share or confirm on WhatsApp. */
export function restaurantReservationMessage(input: RestaurantReservationInput): string {
  const when = [clean(input.date), clean(input.time)].filter(Boolean).join(" at ");
  const size = input.partySize && input.partySize > 0 ? input.partySize : null;
  return joinLines([
    `Table reservation at ${clean(input.venueName)}`,
    when ? `When: ${when}` : "",
    size ? `Party of ${size}` : "",
    clean(input.tableName) ? `Preferred table: ${clean(input.tableName)}` : "",
    `Details: ${clean(input.url)}`,
    "Sent via Azantix",
  ]);
}
