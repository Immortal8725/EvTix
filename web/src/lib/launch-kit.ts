export type KitAnswers = {
  title: string;
  startDateTime: string;
  venueName: string;
  venueAddress: string;
  city: string;
  capacity: string;
  campus?: string;
};

/** Same checks as the API so organisers see problems before they submit. */
export function kitProblems(kit: string, a: KitAnswers): string[] {
  const out: string[] = [];
  if (!a.title.trim()) out.push("Give the event a name");
  if (!a.startDateTime || Number.isNaN(Date.parse(a.startDateTime))) out.push("Pick a date and time");
  if (!a.venueName.trim() || !a.venueAddress.trim() || !a.city.trim()) out.push("Add the venue, address and city");
  const cap = Number(a.capacity);
  if (!Number.isInteger(cap) || cap < 10 || cap > 100000) out.push("Capacity must be between 10 and 100 000");
  if (kit.startsWith("campus") && !a.campus?.trim()) out.push("Choose the university");
  return out;
}
