"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = require("node:test");
const strict_1 = __importDefault(require("node:assert/strict"));
const admin_tabs_1 = require("../src/lib/admin-tabs");
(0, node_test_1.test)("admins do not see super admin sections", () => {
    const hrefs = (0, admin_tabs_1.tabsFor)(false).map((t) => t.href);
    for (const s of ["/admin/payouts", "/admin/settings", "/admin/audit", "/admin/roles", "/admin/admins", "/admin/organisers"]) {
        strict_1.default.ok(!hrefs.includes(s), s);
    }
    strict_1.default.ok(hrefs.includes("/admin") && hrefs.includes("/admin/applications") && hrefs.includes("/admin/lookup"));
});
(0, node_test_1.test)("super admins see every section", () => {
    strict_1.default.equal((0, admin_tabs_1.tabsFor)(true).length, admin_tabs_1.ADMIN_TABS.length);
});
