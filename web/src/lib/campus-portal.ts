/** Shapes and helpers for the campus portal. The API enforces every rule; these only drive the screens. */
export type Society = { id: string; name: string; slug: string; about?: string; members: number; upcoming: number; joined: boolean; lead: boolean };
export type MySociety = { id: string; name: string; slug: string; status: string; reason?: string; createdAt: string };
export type CampusHome = { campus?: string; verified: boolean; societies: Society[]; mine: MySociety[] };
export type SocietyEvent = { id: string; title: string; slug?: string; startDateTime: string; status?: string; tickets?: number; memberTickets?: number };
export type Manage = {
  id: string; name: string; campus: string; status: string; reason?: string; members: number; joinedLast30Days: number;
  events: SocietyEvent[]; hostable: SocietyEvent[];
  isLead?: boolean; admins?: { id: string; name: string }[];
  profile?: { kind: string; about?: string; logoUrl?: string; whatsappUrl?: string; instagram?: string; website?: string };
};
export type AmbassadorDash = {
  code: string; assigned: boolean; campus?: string; status?: string; verifiedStudents?: number; studentsReferred?: number;
  ordersViaLink?: number; societiesApproved?: number; societiesPending?: number;
  pending?: { id: string; name: string; about?: string; createdAt: string; endorsed: boolean }[];
  events?: (SocietyEvent & { society?: string })[];
};
export type AdminSociety = { id: string; name: string; campus: string; about?: string; status: string; reason?: string; createdAt: string; endorsed: boolean; members: number; lead: string };
export type AmbassadorRow = { id: string; name: string; phone: string; campus?: string; status: string; studentsReferred: number };

export const SOCIETY_STATUS: Record<string, string> = {
  pending: "Waiting for review",
  approved: "Approved",
  rejected: "Not approved",
  suspended: "Suspended",
};

/** Admin moves per status; mirrors CampusRules.next on the server. */
export function societyActions(status: string): string[] {
  if (status === "pending") return ["approve", "reject"];
  if (status === "approved") return ["suspend"];
  if (status === "suspended") return ["restore"];
  return [];
}

export const needsReason = (action: string) => action === "reject" || action === "suspend";

export function societyNameProblem(name: string): string | null {
  const n = name.trim().replace(/\s+/g, " ");
  if (n.length < 3 || n.length > 80) return "Society names are 3 to 80 characters.";
  if (!/\p{L}/u.test(n)) return "Society names need letters.";
  return null;
}

export function ambassadorLink(site: string, code: string, slug?: string): string {
  const base = site.replace(/\/+$/, "");
  const c = encodeURIComponent(code);
  return slug ? `${base}/events/${slug}?ref=${c}` : `${base}/campus?ref=${c}`;
}

export function shortDate(iso?: string): string {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString("en-ZA", { weekday: "short", day: "numeric", month: "short", timeZone: "Africa/Johannesburg" });
}
