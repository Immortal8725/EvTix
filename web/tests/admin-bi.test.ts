import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buildBiExportUrl,
  buildBiOverviewUrl,
  filterAndSortOrganisers,
  formatCompactZarCents,
  formatDelta,
  formatSastTimestamp,
  formatZarCents,
  validatePowerBiUrl,
  type BiOrganiserRow,
} from "../src/lib/admin-bi";

test("formatZarCents and compact ZAR format South African Rand cleanly", () => {
  assert.match(formatZarCents(0), /^R\s0$/);
  assert.match(formatZarCents(125000), /^R\s1[\s,\u00a0]250$/);
  assert.match(formatZarCents(125050), /^R\s1[\s,\u00a0]250[.,]50$/);
  assert.equal(formatCompactZarCents(50000), "R 500");
  assert.equal(formatCompactZarCents(1_250_000), "R 13k");
  assert.equal(formatCompactZarCents(150_000_000), "R 1.5M");
});

test("formatDelta handles positive, negative, zero, and null deltas", () => {
  assert.deepEqual(formatDelta(12.5), { label: "+12.5%", tone: "up" });
  assert.deepEqual(formatDelta(-4.2), { label: "-4.2%", tone: "down" });
  assert.deepEqual(formatDelta(0), { label: "0.0%", tone: "flat" });
  assert.deepEqual(formatDelta(null), { label: "—", tone: "flat" });
});

test("formatSastTimestamp converts UTC ISO string to SAST", () => {
  const formatted = formatSastTimestamp("2026-12-25T08:30:00Z");
  assert.ok(formatted.endsWith("SAST"), formatted);
  assert.ok(formatted.includes("10:30"), formatted);
});

test("validatePowerBiUrl enforces Microsoft HTTPS allowlist", () => {
  assert.deepEqual(validatePowerBiUrl(""), { ok: true, url: null });
  assert.deepEqual(validatePowerBiUrl("https://app.powerbi.com/reportEmbed?reportId=abc"), {
    ok: true,
    url: "https://app.powerbi.com/reportEmbed?reportId=abc",
  });
  assert.deepEqual(validatePowerBiUrl("https://app.fabric.microsoft.com/view?r=xyz"), {
    ok: true,
    url: "https://app.fabric.microsoft.com/view?r=xyz",
  });
  assert.equal(validatePowerBiUrl("http://app.powerbi.com/view?r=1").ok, false);
  assert.equal(validatePowerBiUrl("https://evil.example.com/view?r=1").ok, false);
  assert.equal(validatePowerBiUrl("javascript:alert(1)").ok, false);
});

test("filterAndSortOrganisers searches and sorts accurately", () => {
  const rows: BiOrganiserRow[] = [
    { organiserId: "1", name: "Soweto Nights", slug: "soweto-nights", eventsCount: 4, ticketsSold: 420, grossRevenueCents: 18_500_00, payoutStatusSummary: "2 paid" },
    { organiserId: "2", name: "Cape Groove", slug: "cape-groove", eventsCount: 7, ticketsSold: 310, grossRevenueCents: 24_000_00, payoutStatusSummary: "1 pending" },
    { organiserId: "3", name: "Pretoria Live", slug: "pretoria-live", eventsCount: 2, ticketsSold: 510, grossRevenueCents: 12_000_00, payoutStatusSummary: "1 paid" },
  ];

  const byRev = filterAndSortOrganisers(rows, "", "grossRevenueCents", "desc");
  assert.deepEqual(byRev.map((r) => r.name), ["Cape Groove", "Soweto Nights", "Pretoria Live"]);

  const byTickets = filterAndSortOrganisers(rows, "", "ticketsSold", "desc");
  assert.deepEqual(byTickets.map((r) => r.name), ["Pretoria Live", "Soweto Nights", "Cape Groove"]);

  const filtered = filterAndSortOrganisers(rows, "pending", "name", "asc");
  assert.deepEqual(filtered.map((r) => r.name), ["Cape Groove"]);
});

test("BI overview and CSV export URL builders encode range and city cleanly", () => {
  assert.equal(buildBiOverviewUrl("30d", "all"), "/api/v1/admin/bi/overview?range=30d");
  assert.equal(buildBiOverviewUrl("7d", "Johannesburg"), "/api/v1/admin/bi/overview?range=7d&city=Johannesburg");
  assert.equal(buildBiExportUrl("organisers", "90d", "Cape Town"), "/api/v1/admin/bi/export.csv?dataset=organisers&range=90d&city=Cape+Town");
});
