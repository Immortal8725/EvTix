/** POPIA s69 wording, identical to the API's ConsentRules so the record matches what the buyer saw. */
export function consentWording(organiser?: string): string {
  return `Yes, ${organiser?.trim() || "this organiser"} may WhatsApp me about their future events. I can reply STOP at any time.`;
}

export const AZANTIX_WORDING =
  "Yes, Azantix may WhatsApp me about events from other organisers near me. I can reply STOP at any time.";

export type Consent = { organizerId: string | null; organizer: string; status: "granted" | "withdrawn"; updatedAt: string };

/** Sorted for the settings page: Azantix first, then organisers A to Z. */
export function sortConsents(list: Consent[]): Consent[] {
  return [...list].sort((a, b) =>
    a.organizerId === null ? -1 : b.organizerId === null ? 1 : a.organizer.localeCompare(b.organizer),
  );
}
