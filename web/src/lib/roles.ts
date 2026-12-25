/** Pure helpers for the website role switcher. The server still enforces every role. */

export type MenuLink = { href: string; label: string };
export type MenuSection = { title: string; links: MenuLink[] };

const GATE = new Set(["scanner", "staff", "supervisor"]);

/** Roles this person actually holds, active role first, no duplicates. Explorer is always held. */
export function heldRoles(user: { role: string; roles?: string[] } | null | undefined): string[] {
  if (!user) return [];
  const all = [user.role, ...(user.roles ?? []), "buyer"].filter((r): r is string => !!r && r.trim() !== "");
  return Array.from(new Set(all));
}

/** The switcher only appears when there is more than one role to pick from. */
export function canSwitch(user: { role: string; roles?: string[] } | null | undefined) {
  return heldRoles(user).length > 1;
}

/** Where each role lands after switching. */
export function landingFor(role: string) {
  if (role === "admin" || role === "super_admin") return "/admin";
  if (role === "organizer") return "/organizer";
  if (GATE.has(role)) return "/scanner";
  if (role === "crew") return "/jobs/profile";
  if (role === "vendor") return "/vendor";
  if (role === "affiliate") return "/affiliate";
  if (role === "ambassador") return "/ambassador";
  return "/";
}

/** Role-only menu sections, shown for the active role only. */
export function sectionsFor(role: string | null | undefined): MenuSection[] {
  if (role === "super_admin" || role === "admin") {
    return [{
      title: role === "super_admin" ? "Super admin" : "Admin",
      links: [
        { href: "/admin", label: "Overview" },
        { href: "/admin/applications", label: "Applications" },
        { href: "/admin/lookup", label: "Lookup" },
        ...(role === "super_admin"
          ? [{ href: "/admin/roles", label: "Roles" }, { href: "/admin/payouts", label: "Payouts" }, { href: "/admin/settings", label: "Settings" }]
          : []),
      ],
    }];
  }
  if (role === "organizer") {
    return [{ title: "Organiser", links: [{ href: "/organizer", label: "Dashboard" }, { href: "/scanner", label: "Scanner" }, { href: "/door", label: "Door till" }] }];
  }
  if (role && GATE.has(role)) {
    return [{ title: "Gate", links: [{ href: "/scanner", label: "Scanner" }, { href: "/door", label: "Door till" }] }];
  }
  if (role === "vendor") return [{ title: "Vendor", links: [{ href: "/vendor", label: "Vendor dashboard" }] }];
  if (role === "affiliate") return [{ title: "Affiliate", links: [{ href: "/affiliate", label: "Affiliate dashboard" }] }];
  if (role === "ambassador") return [{ title: "Ambassador", links: [{ href: "/ambassador", label: "Ambassador dashboard" }] }];
  if (role === "crew") return [{ title: "Crew", links: [{ href: "/jobs/profile", label: "Crew profile" }] }];
  return [];
}
