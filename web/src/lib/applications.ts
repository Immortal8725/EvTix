export type AppStatus = "pending" | "approved" | "declined";

export type Application = {
  role: string;
  label: string;
  status: AppStatus;
  reason?: string | null;
  submittedAt?: string;
  decidedAt?: string | null;
  nextStep: string;
  canReapply: boolean;
  businessName?: string;
  businessReview?: AppStatus | null;
  roleReview?: AppStatus | null;
};

/** Roles a person can ask for themselves. Gate roles come from event staff PINs; admin roles are granted directly. */
export const ASKABLE = ["organizer", "crew", "vendor"] as const;

export const STATUS_TEXT: Record<AppStatus, string> = {
  pending: "In review",
  approved: "Approved",
  declined: "Declined",
};

export function statusTone(s: AppStatus): "gold" | "moss" | "danger" {
  return s === "approved" ? "moss" : s === "declined" ? "danger" : "gold";
}

/** Where to go to act on an application. */
export function actionFor(a: Application): { href?: string; label: string; reask?: boolean } | null {
  if (a.status === "approved") {
    const home: Record<string, string> = { organizer: "/organizer", crew: "/jobs/profile", vendor: "/vendor" };
    return { href: home[a.role] ?? "/", label: `Open ${a.label.toLowerCase()} tools` };
  }
  if (a.status === "declined" && a.canReapply) {
    return a.role === "organizer" ? { href: "/organizer/apply", label: "Update and resend" } : { label: "Ask again", reask: true };
  }
  return null;
}

/** Roles the person could still ask for: not held and no card yet (a declined card has its own "Ask again"). */
export function stillAskable(apps: Application[], held: string[]): string[] {
  const open = new Set(apps.map((a) => a.role));
  return ASKABLE.filter((r) => !held.includes(r) && !open.has(r));
}

export function dayLabel(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-ZA", { day: "numeric", month: "short", year: "numeric" });
}
