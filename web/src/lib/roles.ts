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

type RoleUser = { role: string; roles?: string[] } | null | undefined;

const lower = (roles: string[]) => roles.map((r) => r.toLowerCase());

/** True when this account holds any of the given roles, whatever role its current token is using. */
export function holdsAny(user: RoleUser, wanted: readonly string[]): boolean {
  const held = lower(heldRoles(user));
  return wanted.some((w) => held.includes(w));
}

export const ORGANISER_ROLES = ["organizer", "organiser"] as const;
export const ADMIN_ROLES = ["admin", "super_admin"] as const;
export const GATE_ROLES = ["scanner", "staff", "supervisor", "box_office"] as const;

/** Organiser tools: organisers, and admins who can open every organiser endpoint. */
export function hasOrganiserTools(user: RoleUser) {
  return holdsAny(user, [...ORGANISER_ROLES, ...ADMIN_ROLES]);
}
export function hasAdminTools(user: RoleUser) {
  return holdsAny(user, ADMIN_ROLES);
}
/** Door Scanner: door staff, and organisers/admins who run their own doors. */
export function hasScannerTools(user: RoleUser) {
  return holdsAny(user, [...GATE_ROLES, ...ORGANISER_ROLES, ...ADMIN_ROLES]);
}

/**
 * The server authorises the role carried by the current token. With no visible role switcher,
 * opening a tool quietly moves the token to a held role that the tool accepts. Returns the role
 * to switch to, or null when the current token already works or the account does not hold one.
 */
export function roleToActivate(path: string, user: RoleUser): string | null {
  if (!user) return null;
  const active = (user.role || "").toLowerCase();
  const held = lower(heldRoles(user));
  const pick = (accepted: readonly string[], preference: readonly string[]) => {
    if (accepted.includes(active)) return null;
    return preference.find((r) => held.includes(r)) ?? null;
  };
  if (path === "/admin" || path.startsWith("/admin/")) {
    return pick(ADMIN_ROLES, ["super_admin", "admin"]);
  }
  if (path === "/organizer" || path.startsWith("/organizer/")) {
    // Onboarding and plans are open to every account.
    if (path.startsWith("/organizer/apply") || path.startsWith("/organizer/tiers")) return null;
    return pick([...ORGANISER_ROLES, ...ADMIN_ROLES], ["organizer", "organiser", "super_admin", "admin"]);
  }
  if (path === "/door" || path.startsWith("/door/")) return pick(["supervisor"], ["supervisor"]);
  if (path === "/vendor" || path.startsWith("/vendor/")) return pick(["vendor"], ["vendor"]);
  if (path === "/affiliate" || path.startsWith("/affiliate/")) return pick(["affiliate"], ["affiliate"]);
  if (path === "/ambassador" || path.startsWith("/ambassador/")) return pick(["ambassador"], ["ambassador"]);
  if (path === "/jobs/profile" || path.startsWith("/jobs/profile/")) return pick(["crew"], ["crew"]);
  return null;
}

/** Pages whose data may need the token moved to a held role before they load. */
export function isToolPath(path: string) {
  return ["/admin", "/organizer", "/door", "/vendor", "/affiliate", "/ambassador", "/jobs/profile"].some(
    (p) => path === p || path.startsWith(p + "/"),
  );
}

/** Tool links for the desktop Workspace menu, from every role the account holds (no switching). */
export function capabilitySections(user: RoleUser): MenuSection[] {
  if (!user) return [];
  const out: MenuSection[] = [];
  if (hasAdminTools(user)) {
    const sup = holdsAny(user, ["super_admin"]);
    out.push({
      title: sup ? "Super admin" : "Admin",
      links: [
        { href: "/admin", label: "Admin & BI" },
        { href: "/admin/applications", label: "Applications" },
        { href: "/admin/lookup", label: "Lookup" },
        ...(sup ? [{ href: "/admin/roles", label: "Roles" }, { href: "/admin/payouts", label: "Payouts" }, { href: "/admin/settings", label: "Settings" }] : []),
      ],
    });
  }
  if (hasOrganiserTools(user)) {
    out.push({ title: "Organiser", links: [{ href: "/organizer", label: "Organiser Dashboard" }, { href: "/scanner", label: "Door Scanner" }, { href: "/door", label: "Door till" }] });
  } else if (hasScannerTools(user)) {
    out.push({ title: "Door", links: [{ href: "/scanner", label: "Door Scanner" }, ...(holdsAny(user, ["supervisor"]) ? [{ href: "/door", label: "Door till" }] : [])] });
  }
  const extra: MenuLink[] = [];
  if (holdsAny(user, ["vendor"])) extra.push({ href: "/vendor", label: "Vendor dashboard" });
  if (holdsAny(user, ["affiliate"])) extra.push({ href: "/affiliate", label: "Affiliate dashboard" });
  if (holdsAny(user, ["ambassador"])) extra.push({ href: "/ambassador", label: "Ambassador dashboard" });
  if (holdsAny(user, ["crew"])) extra.push({ href: "/jobs/profile", label: "Crew profile" });
  if (extra.length) out.push({ title: "More tools", links: extra });
  return out;
}
