/** The create-event wizard: five steps, each with its own checks. */
export const STEPS = ["Basics", "When & where", "Entry & repeats", "Preview", "Publish"] as const;
export type StepName = (typeof STEPS)[number];

export type EventDraft = {
  title: string;
  description: string;
  venueName: string;
  city: string;
  startDateTime: string;
  endDateTime: string;
};

/** Problems that stop the organiser moving past a step. Tickets are checked by ticketProblems. */
export function stepProblems(step: number, d: EventDraft, now = Date.now()): string[] {
  const out: string[] = [];
  if (step === 0) {
    if (d.title.trim().length < 3) out.push("Give the event a name of at least 3 letters");
    if (d.description.trim().length < 10) out.push("Add a short description so people know what to expect");
  }
  if (step === 1) {
    if (d.venueName.trim().length < 3) out.push("Add the venue name");
    if (!d.city.trim()) out.push("Add the city");
    const start = new Date(d.startDateTime).getTime();
    const end = new Date(d.endDateTime).getTime();
    if (Number.isNaN(start)) out.push("Pick when it starts");
    else if (start < now) out.push("The start time is in the past");
    if (Number.isNaN(end)) out.push("Pick when it ends");
    else if (!Number.isNaN(start) && end <= start) out.push("The end must be after the start");
  }
  return out;
}

/** Problems with an external listing (tickets sold on another site). Checked on the Tickets step instead of ticket types. */
export function externalProblems(url: string, label: string): string[] {
  const out: string[] = [];
  let ok = false;
  try {
    const u = new URL(url.trim());
    ok = u.protocol === "https:" && u.hostname.includes(".") && !u.username && !u.password;
  } catch {
    ok = false;
  }
  if (!ok) out.push("Add the official ticket link. It must start with https://");
  if (label.trim().length > 80) out.push("Keep the button label under 80 characters");
  return out;
}

export const DRAFT_KEY = "azantix.create-event.draft";
