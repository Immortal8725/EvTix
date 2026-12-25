import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { menuDrawerItemsFor } from "../src/lib/market-grid";
import { capabilitySections, roleToActivate } from "../src/lib/roles";

const src = (p: string) => readFileSync(join(__dirname, "..", "..", p), "utf8");
const labels = (role: string | null, roles?: string[]) => menuDrawerItemsFor(role, roles).map((i) => i.label);

test("everyday accounts see Host an event and Organiser plans, never role-switcher clutter or staff tools", () => {
  for (const l of [labels("buyer", ["buyer"]), labels(null)]) {
    assert.ok(l.includes("Host an event"));
    assert.ok(l.includes("Organiser plans"));
    assert.ok(!l.includes("Organiser Dashboard"));
    assert.ok(!l.includes("Door Scanner"));
    assert.ok(!l.includes("Admin & BI"));
    assert.ok(!l.some((x) => /switch|role/i.test(x)), l.join(", "));
  }
  assert.equal(menuDrawerItemsFor("buyer").find((i) => i.label === "Host an event")?.href, "/organizer/apply");
});

test("capability links appear only for accounts that hold them, whatever role the token is on", () => {
  const organiser = labels("buyer", ["buyer", "organizer"]);
  assert.ok(organiser.includes("Organiser Dashboard"));
  assert.ok(organiser.includes("Door Scanner"));
  assert.ok(!organiser.includes("Host an event"));
  assert.ok(!organiser.includes("Admin & BI"));

  const staff = labels("buyer", ["buyer", "scanner"]);
  assert.ok(staff.includes("Door Scanner"));
  assert.ok(staff.includes("Host an event"));
  assert.ok(!staff.includes("Admin & BI"));

  const admin = labels("buyer", ["buyer", "super_admin"]);
  assert.ok(admin.includes("Admin & BI"));
  assert.ok(admin.includes("Organiser Dashboard"));

  assert.ok(labels("buyer", ["buyer", "vendor"]).includes("Vendor dashboard"));
  assert.ok(labels("buyer", ["buyer", "crew"]).includes("Crew profile"));
});

test("everyday web surfaces no longer render the role switcher or the sign-in role picker", () => {
  const shell = src("src/components/shell.tsx");
  assert.ok(!shell.includes("RoleSwitcher"));
  assert.ok(!shell.includes("Switch role"));
  const login = src("src/app/login/page.tsx");
  assert.ok(!login.includes("Signed in as"));
  assert.ok(!login.includes("How are you using Azantix today?"));
  // Admin role management keeps its raw role labels.
  const adminRoles = src("src/app/admin/roles/page.tsx");
  assert.ok(adminRoles.includes("Explorer · always"));
  assert.ok(adminRoles.includes("roleLabel"));
});

test("opening a tool quietly moves the token to a held role the tool accepts", () => {
  assert.equal(roleToActivate("/organizer", { role: "buyer", roles: ["buyer", "organizer"] }), "organizer");
  assert.equal(roleToActivate("/organizer/events/new", { role: "buyer", roles: ["buyer", "organizer"] }), "organizer");
  assert.equal(roleToActivate("/organizer", { role: "organizer", roles: ["buyer", "organizer"] }), null);
  assert.equal(roleToActivate("/organizer", { role: "admin", roles: ["buyer", "admin"] }), null);
  assert.equal(roleToActivate("/organizer", { role: "buyer", roles: ["buyer"] }), null);
  assert.equal(roleToActivate("/organizer/apply", { role: "buyer", roles: ["buyer", "organizer"] }), null);
  assert.equal(roleToActivate("/organizer/tiers", { role: "buyer", roles: ["buyer", "organizer"] }), null);
  assert.equal(roleToActivate("/admin/roles", { role: "buyer", roles: ["buyer", "super_admin"] }), "super_admin");
  assert.equal(roleToActivate("/admin", { role: "super_admin", roles: ["buyer", "super_admin"] }), null);
  assert.equal(roleToActivate("/vendor", { role: "organizer", roles: ["buyer", "organizer", "vendor"] }), "vendor");
  assert.equal(roleToActivate("/", { role: "buyer", roles: ["buyer", "organizer"] }), null);
});

test("desktop Workspace menu lists tools from every held role without switching", () => {
  const sections = capabilitySections({ role: "buyer", roles: ["buyer", "organizer", "super_admin"] });
  const hrefs = sections.flatMap((s) => s.links.map((l) => l.href));
  assert.ok(hrefs.includes("/admin"));
  assert.ok(hrefs.includes("/admin/roles"));
  assert.ok(hrefs.includes("/organizer"));
  assert.deepEqual(capabilitySections({ role: "buyer", roles: ["buyer"] }), []);
  assert.deepEqual(capabilitySections(null), []);
});
