"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ADMIN_TABS = void 0;
exports.tabsFor = tabsFor;
/** Admin portal sections. Super-only tabs are hidden for admins and also refused by the API. */
exports.ADMIN_TABS = [
    { href: "/admin", label: "Dashboard" },
    { href: "/admin/applications", label: "Applications" },
    { href: "/admin/events", label: "Events" },
    { href: "/admin/reports", label: "Reports" },
    { href: "/admin/lookup", label: "Order lookup" },
    { href: "/admin/payouts", label: "Payouts", superOnly: true },
    { href: "/admin/organisers", label: "Organisers", superOnly: true },
    { href: "/admin/admins", label: "Admins", superOnly: true },
    { href: "/admin/roles", label: "Roles", superOnly: true },
    { href: "/admin/settings", label: "Settings & finance", superOnly: true },
    { href: "/admin/audit", label: "Audit log", superOnly: true },
];
/** Tabs visible to this role. Purely presentational: hidden tabs are also refused by the API. */
function tabsFor(superAdmin) {
    return exports.ADMIN_TABS.filter((t) => superAdmin || !t.superOnly);
}
