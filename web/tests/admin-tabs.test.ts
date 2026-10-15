import { test } from "node:test";
import assert from "node:assert/strict";
import { ADMIN_TABS, tabsFor } from "../src/lib/admin-tabs";

test("admins do not see super admin sections", () => {
  const hrefs = tabsFor(false).map((t) => t.href);
  for (const s of ["/admin/payouts", "/admin/settings", "/admin/audit", "/admin/roles", "/admin/admins", "/admin/organisers", "/admin/affiliates", "/admin/ambassadors"]) {
    assert.ok(!hrefs.includes(s), s);
  }
  assert.ok(hrefs.includes("/admin") && hrefs.includes("/admin/applications") && hrefs.includes("/admin/lookup") && hrefs.includes("/admin/societies"));
});

test("super admins see every section", () => {
  assert.equal(tabsFor(true).length, ADMIN_TABS.length);
});
