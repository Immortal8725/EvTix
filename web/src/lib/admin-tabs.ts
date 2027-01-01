/** Admin portal sections. Super-only tabs are hidden for admins and also refused by the API. */
export const ADMIN_TABS: { href: string; label: string; superOnly?: boolean }[] = [
  { href: "/admin", label: "Dashboard" },
  { href: "/admin/ops", label: "Ops", superOnly: true },
  { href: "/admin/applications", label: "Applications" },
  { href: "/admin/events", label: "Events" },
  { href: "/admin/reports", label: "Reports" },
  { href: "/admin/checkout", label: "Checkout" },
  { href: "/admin/verified", label: "Verified badges" },
  { href: "/admin/lookup", label: "Order lookup" },
  { href: "/admin/societies", label: "Societies" },
  { href: "/admin/payouts", label: "Payouts", superOnly: true },
  { href: "/admin/organisers", label: "Organisers", superOnly: true },
  { href: "/admin/admins", label: "Admins", superOnly: true },
  { href: "/admin/roles", label: "Roles", superOnly: true },
  { href: "/admin/settings", label: "Settings & finance", superOnly: true },
  { href: "/admin/affiliates", label: "Affiliates", superOnly: true },
  { href: "/admin/ambassadors", label: "Ambassadors", superOnly: true },
  { href: "/admin/reviews", label: "Reviews", superOnly: true },
  { href: "/admin/blog-writers", label: "Blog", superOnly: true },
  { href: "/admin/support-requests", label: "Support", superOnly: true },
  { href: "/admin/deletions", label: "Data deletion", superOnly: true },
  { href: "/admin/audit", label: "Audit log", superOnly: true },
];

/** Tabs visible to this role. Purely presentational: hidden tabs are also refused by the API. */
export function tabsFor(superAdmin: boolean) {
  return ADMIN_TABS.filter((t) => superAdmin || !t.superOnly);
}
