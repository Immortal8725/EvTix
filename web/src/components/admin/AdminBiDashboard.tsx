"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  ArrowDownUp,
  BarChart3,
  ChevronDown,
  ChevronUp,
  Database,
  Download,
  ExternalLink,
  RefreshCw,
  Search,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import { Badge, Button, Input } from "@/components/ui";
import { useAdmin, type Overview } from "@/lib/admin";
import { api, getToken, SESSION_EVENT, zar } from "@/lib/api";
import {
  BI_DATASETS,
  BI_RANGES,
  buildBiExportUrl,
  buildBiOverviewUrl,
  filterAndSortOrganisers,
  formatCount,
  formatDelta,
  formatSastTimestamp,
  formatZarCents,
  validatePowerBiUrl,
  type BiDataset,
  type BiOverview,
  type BiRange,
  type OrganiserSortKey,
} from "@/lib/admin-bi";
import {
  CityCategoryRankedChart,
  PayoutPipelineChart,
  RevenueTicketsChart,
} from "./AdminBiCharts";
import { AdminBiTrending } from "./AdminBiTrending";

function KpiCard({
  label,
  value,
  sublabel,
  delta,
  href,
  alert,
}: {
  label: string;
  value: string;
  sublabel?: string;
  delta?: number | null;
  href?: string;
  alert?: boolean;
}) {
  const d = delta !== undefined ? formatDelta(delta) : null;
  const content = (
    <div
      className={`card flex h-full flex-col justify-between p-4 transition hover:border-gold/50 ${
        alert ? "ring-1 ring-ember" : ""
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-paper/70">{label}</p>
        {d && (
          <span
            className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
              d.tone === "up"
                ? "bg-success/15 text-success"
                : d.tone === "down"
                  ? "bg-danger/15 text-danger"
                  : "bg-white/8 text-paper/70"
            }`}
          >
            {d.label}
          </span>
        )}
      </div>
      <div className="mt-2">
        <p className="font-display text-2xl sm:text-3xl">{value}</p>
        {sublabel && <p className="mt-1 text-xs text-paper/70">{sublabel}</p>}
      </div>
    </div>
  );
  return href ? (
    <Link href={href} className="block focus-visible:outline-none">
      {content}
    </Link>
  ) : (
    content
  );
}

/**
 * Executive Power BI-style Super Admin Analytics Dashboard in the Azantix identity.
 * Server-role-enforced via /api/v1/admin/bi/* endpoints.
 */
export function AdminBiDashboard() {
  const { data: legacyOverview } = useAdmin<Overview>("/api/v1/admin/overview");

  const [range, setRange] = useState<BiRange>("30d");
  const [city, setCity] = useState<string>("all");
  const [bi, setBi] = useState<BiOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [exportOpen, setExportOpen] = useState(false);
  const [exporting, setExporting] = useState<BiDataset | null>(null);

  const [orgQuery, setOrgQuery] = useState("");
  const [orgSort, setOrgSort] = useState<OrganiserSortKey>("grossRevenueCents");
  const [orgDir, setOrgDir] = useState<"asc" | "desc">("desc");

  const [embedOpen, setEmbedOpen] = useState(false);
  const [embedInput, setEmbedInput] = useState("");
  const [savingEmbed, setSavingEmbed] = useState(false);

  const fetchBi = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api<BiOverview>(buildBiOverviewUrl(range, city));
      setBi(data);
      setEmbedInput(data.powerBiEmbedUrl ?? "");
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [range, city]);

  useEffect(() => {
    fetchBi();
    window.addEventListener(SESSION_EVENT, fetchBi);
    return () => window.removeEventListener(SESSION_EVENT, fetchBi);
  }, [fetchBi]);

  const sortedOrganisers = useMemo(
    () => filterAndSortOrganisers(bi?.topOrganisers ?? [], orgQuery, orgSort, orgDir),
    [bi?.topOrganisers, orgQuery, orgSort, orgDir],
  );

  const toggleOrgSort = (key: OrganiserSortKey) => {
    if (orgSort === key) {
      setOrgDir((d) => (d === "desc" ? "asc" : "desc"));
    } else {
      setOrgSort(key);
      setOrgDir(key === "name" ? "asc" : "desc");
    }
  };

  const handleExportCsv = async (dataset: BiDataset) => {
    setExporting(dataset);
    setExportOpen(false);
    try {
      const url = buildBiExportUrl(dataset, range, city);
      const token = getToken();
      const res = await fetch(url, {
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      });
      if (!res.ok) {
        throw new Error(`Export failed (${res.status})`);
      }
      const blob = await res.blob();
      const objectUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = objectUrl;
      a.download = `azantix-bi-${dataset}-${range}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(objectUrl);
      toast.success(`Exported ${dataset} CSV for Power BI`);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setExporting(null);
    }
  };

  const handleSaveEmbed = async () => {
    const check = validatePowerBiUrl(embedInput);
    if (!check.ok) {
      toast.error(check.error);
      return;
    }
    setSavingEmbed(true);
    try {
      const saved = await api<{ embedUrl: string | null }>("/api/v1/admin/bi/embed", {
        method: "PUT",
        body: JSON.stringify({ embedUrl: check.url ?? "" }),
      });
      setBi((prev) => (prev ? { ...prev, powerBiEmbedUrl: saved.embedUrl } : prev));
      setEmbedInput(saved.embedUrl ?? "");
      toast.success(saved.embedUrl ? "Power BI embed URL saved" : "Power BI embed cleared");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSavingEmbed(false);
    }
  };

  if (error && !bi) {
    return (
      <div className="card space-y-3 p-6">
        <p className="font-display text-2xl">Unable to load BI analytics</p>
        <p className="text-sm text-paper/70">{error}</p>
        <Button variant="ghost" onClick={fetchBi}>
          Retry
        </Button>
      </div>
    );
  }

  const kpis = bi?.kpis;
  const health = bi?.systemHealth;
  const queueTotal =
    (kpis?.openReportsCount ?? 0) +
    (kpis?.pendingApplicationsCount ?? 0) +
    (kpis?.openSupportCount ?? 0);

  return (
    <div className="space-y-6">
      {/* Top BI Control Bar (Slicers) */}
      <section
        aria-label="Analytics slicers and Power BI export controls"
        className="card flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between"
      >
        <div className="flex flex-wrap items-center gap-2">
          <div className="mr-1 inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-gold">
            <BarChart3 className="h-4 w-4" />
            <span>BI Analytics</span>
          </div>

          {/* Date-range slicer pills */}
          <div
            role="group"
            aria-label="Date range slicer"
            className="inline-flex rounded-full border border-line bg-page p-0.5"
          >
            {BI_RANGES.map((r) => (
              <button
                key={r.value}
                type="button"
                onClick={() => setRange(r.value)}
                aria-pressed={range === r.value}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                  range === r.value ? "bg-gold text-ink" : "text-paper/75 hover:text-paper"
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>

          {/* City filter dropdown */}
          <label className="inline-flex items-center gap-1.5">
            <span className="sr-only">Filter by city</span>
            <select
              aria-label="Filter by city"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="rounded-full border border-line bg-input px-3 py-1.5 text-xs font-semibold text-paper outline-none focus:border-gold"
            >
              <option value="all">All South Africa</option>
              {(bi?.eventsByCity ?? []).map((c) => (
                <option key={c.city} value={c.city}>
                  {c.city} ({c.eventsCount})
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Export for Power BI (CSV) dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setExportOpen((v) => !v)}
              disabled={exporting != null}
              className="inline-flex items-center gap-1.5 rounded-full border border-gold/50 bg-gold/10 px-3.5 py-1.5 text-xs font-semibold text-gold transition hover:bg-gold hover:text-ink disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{exporting ? `Exporting ${exporting}…` : "Export for Power BI (CSV)"}</span>
              <ChevronDown className="h-3.5 w-3.5" />
            </button>
            {exportOpen && (
              <div className="absolute right-0 z-20 mt-2 w-48 rounded-xl border border-line bg-card p-1.5 shadow-xl">
                {BI_DATASETS.map((ds) => (
                  <button
                    key={ds.value}
                    type="button"
                    onClick={() => handleExportCsv(ds.value)}
                    className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-semibold text-paper transition hover:bg-gold/15 hover:text-gold"
                  >
                    <span>{ds.label} CSV</span>
                    <Download className="h-3.5 w-3.5 opacity-70" />
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={fetchBi}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-full border border-line px-3 py-1.5 text-xs font-semibold text-paper/85 transition hover:border-gold hover:text-gold disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>

          <span className="text-[11px] text-paper/70">
            Updated {formatSastTimestamp(bi?.generatedAtUtc)}
          </span>
        </div>
      </section>

      {/* Executive KPI Strip */}
      <section aria-label="Executive key performance indicators">
        {loading && !bi ? (
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div key={idx} className="card h-28 animate-pulse p-4" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
            <KpiCard
              label="Gross Revenue"
              value={formatZarCents(kpis?.grossRevenueCents)}
              delta={kpis?.grossRevenueDeltaPct}
              sublabel={`Platform fees: ${formatZarCents(kpis?.platformFeesCents)}`}
              href={bi?.superAdmin ? "/admin/settings" : undefined}
            />
            <KpiCard
              label="Tickets Sold"
              value={formatCount(kpis?.ticketsSold)}
              delta={kpis?.ticketsSoldDeltaPct}
              sublabel={
                legacyOverview
                  ? `Today: ${formatCount(legacyOverview.todayOrders)} orders (${zar(legacyOverview.todaySales)})`
                  : "Valid & scanned tickets"
              }
              href="/admin/lookup"
            />
            <KpiCard
              label="Active / New Users"
              value={formatCount(kpis?.activeUsersInRange)}
              delta={kpis?.newUsersDeltaPct}
              sublabel={`${formatCount(kpis?.newUsersInRange)} new · ${formatCount(kpis?.totalUsers)} total`}
              href={bi?.superAdmin ? "/admin/roles" : undefined}
            />
            <KpiCard
              label="Live Events"
              value={formatCount(kpis?.publishedEvents)}
              sublabel={`${formatCount(kpis?.totalEvents)} total events${city !== "all" ? ` in ${city}` : ""}`}
              href="/admin/events"
            />
            <KpiCard
              label="Pending Payouts"
              value={bi?.superAdmin ? formatZarCents(kpis?.pendingPayoutsCents) : "—"}
              sublabel={
                bi?.superAdmin
                  ? `${formatCount(kpis?.pendingPayoutsCount)} awaiting release`
                  : "Super admin only"
              }
              href={bi?.superAdmin ? "/admin/payouts" : undefined}
              alert={bi?.superAdmin && (kpis?.pendingPayoutsCount ?? 0) > 0}
            />
            <KpiCard
              label="Moderation & Support Queue"
              value={formatCount(queueTotal)}
              sublabel={`${formatCount(kpis?.openReportsCount)} reports · ${formatCount(kpis?.pendingApplicationsCount)} apps · ${formatCount(kpis?.openSupportCount)} support`}
              href="/admin/reports"
              alert={queueTotal > 0}
            />
          </div>
        )}
      </section>

      {/* Interactive Charts Grid */}
      {bi && (
        <section aria-label="Revenue, payout, and geographic charts" className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="card p-5 lg:col-span-8">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-xl">Revenue &amp; Ticket Sales Trend</h2>
                <p className="text-xs text-paper/70">
                  {range === "7d" || range === "30d" ? "Daily" : "Weekly"} gross ZAR revenue and tickets sold (SAST)
                </p>
              </div>
              {city !== "all" && (
                <button
                  type="button"
                  onClick={() => setCity("all")}
                  className="rounded-full bg-gold/15 px-2.5 py-1 text-xs font-semibold text-gold hover:bg-gold hover:text-ink"
                >
                  {city} ×
                </button>
              )}
            </div>
            <RevenueTicketsChart data={bi.revenueSeries} />
          </div>

          <div className="card p-5 lg:col-span-4">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="font-display text-xl">Payout Pipeline</h2>
              {bi.superAdmin && (
                <Link href="/admin/payouts" className="text-xs font-semibold text-gold hover:underline">
                  Manage →
                </Link>
              )}
            </div>
            <PayoutPipelineChart data={bi.payoutPipeline} />
          </div>

          <div className="card p-5 lg:col-span-7">
            <CityCategoryRankedChart
              cities={bi.eventsByCity}
              categories={bi.eventsByCategory}
              selectedCity={city}
              onSelectCity={(nextCity) => setCity(nextCity)}
            />
          </div>

          {/* System Health & Ops Pulse */}
          <div className="card flex flex-col justify-between p-5 lg:col-span-5">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Activity className="h-4 w-4 text-gold" />
                  <h2 className="font-display text-xl">System Health &amp; Ops Pulse</h2>
                </div>
                <Badge tone={health?.dbReachable ? "moss" : "danger"}>
                  {health?.dbReachable ? `DB Healthy · ${health.dbLatencyMs} ms` : "DB Unreachable"}
                </Badge>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-xl border border-line/70 bg-page/60 p-2.5 text-center">
                  <p className="text-[11px] uppercase tracking-wide text-paper/70">Posts</p>
                  <p className="mt-0.5 font-display text-lg">{formatCount(health?.totalPosts)}</p>
                </div>
                <div className="rounded-xl border border-line/70 bg-page/60 p-2.5 text-center">
                  <p className="text-[11px] uppercase tracking-wide text-paper/70">Orders</p>
                  <p className="mt-0.5 font-display text-lg">{formatCount(health?.totalOrders)}</p>
                </div>
                <div className="rounded-xl border border-line/70 bg-page/60 p-2.5 text-center">
                  <p className="text-[11px] uppercase tracking-wide text-paper/70">Events</p>
                  <p className="mt-0.5 font-display text-lg">{formatCount(health?.totalEvents)}</p>
                </div>
              </div>

              <ul className="divide-y divide-line/60 text-sm">
                <li className="flex items-center justify-between py-2">
                  <Link href="/admin/applications" className="hover:text-gold">
                    Pending organiser applications
                  </Link>
                  <Badge tone={(health?.pendingApplicationsCount ?? 0) > 0 ? "ember" : "mute"}>
                    {formatCount(health?.pendingApplicationsCount)}
                  </Badge>
                </li>
                <li className="flex items-center justify-between py-2">
                  <Link href="/admin/reports" className="hover:text-gold">
                    Open moderation reports
                  </Link>
                  <Badge tone={(health?.pendingModerationCount ?? 0) > 0 ? "danger" : "mute"}>
                    {formatCount(health?.pendingModerationCount)}
                  </Badge>
                </li>
                <li className="flex items-center justify-between py-2">
                  <Link href="/admin/support-requests" className="hover:text-gold">
                    Open support requests
                  </Link>
                  <Badge tone={(health?.openSupportCount ?? 0) > 0 ? "gold" : "mute"}>
                    {formatCount(health?.openSupportCount)}
                  </Badge>
                </li>
                <li className="flex items-center justify-between py-2">
                  <Link href="/admin/deletions" className="hover:text-gold">
                    Pending POPIA deletion requests
                  </Link>
                  <Badge tone={(health?.pendingDeletionsCount ?? 0) > 0 ? "ember" : "mute"}>
                    {formatCount(health?.pendingDeletionsCount)}
                  </Badge>
                </li>
              </ul>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line/60 pt-3 text-xs text-paper/70">
              <span className="inline-flex items-center gap-1.5">
                <Database className="h-3.5 w-3.5 text-gold" />
                Live PostgreSQL metrics
              </span>
              {bi.superAdmin && (
                <Link href="/admin/ops" className="font-semibold text-gold hover:underline">
                  Open live Ops console →
                </Link>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Live Trending & Leaderboards */}
      {bi?.trending && (
        <AdminBiTrending
          trending={bi.trending}
          cityFilter={city}
          onSelectCity={(nextCity) => setCity(nextCity)}
        />
      )}

      {/* Sortable Organiser Performance Table */}
      {bi && (
        <section aria-label="Organiser performance table" className="card p-5 space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-xl">Organiser Performance</h2>
              <p className="text-xs text-paper/70">
                Ranked by real ticket sales and gross ZAR revenue · No bank details exposed
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-full sm:w-60">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-paper/70" />
                <Input
                  value={orgQuery}
                  onChange={(e) => setOrgQuery(e.target.value)}
                  placeholder="Search organiser…"
                  aria-label="Search organisers"
                  className="py-1.5 pl-8 text-xs"
                />
              </div>
              {bi.superAdmin && (
                <Link
                  href="/admin/organisers"
                  className="rounded-full border border-line px-3 py-1.5 text-xs font-semibold text-paper hover:border-gold hover:text-gold"
                >
                  All organisers →
                </Link>
              )}
            </div>
          </div>

          {!sortedOrganisers.length ? (
            <p className="py-6 text-center text-sm text-paper/70">
              No matching approved organisers in this filter.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[600px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-line text-xs uppercase tracking-wide text-paper/70">
                    <th className="py-2.5 pr-3">
                      <button
                        type="button"
                        onClick={() => toggleOrgSort("name")}
                        className="inline-flex items-center gap-1 hover:text-gold"
                      >
                        Organiser <ArrowDownUp className="h-3 w-3" />
                      </button>
                    </th>
                    <th className="px-3 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => toggleOrgSort("eventsCount")}
                        className="inline-flex items-center gap-1 hover:text-gold"
                      >
                        Events <ArrowDownUp className="h-3 w-3" />
                      </button>
                    </th>
                    <th className="px-3 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => toggleOrgSort("ticketsSold")}
                        className="inline-flex items-center gap-1 hover:text-gold"
                      >
                        Tickets Sold <ArrowDownUp className="h-3 w-3" />
                      </button>
                    </th>
                    <th className="px-3 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => toggleOrgSort("grossRevenueCents")}
                        className="inline-flex items-center gap-1 hover:text-gold"
                      >
                        Gross Revenue <ArrowDownUp className="h-3 w-3" />
                      </button>
                    </th>
                    <th className="py-2.5 pl-3 text-right">Payout Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/50">
                  {sortedOrganisers.map((org) => (
                    <tr key={org.organiserId} className="transition hover:bg-white/3">
                      <td className="py-3 pr-3">
                        <p className="font-semibold">{org.name}</p>
                        {org.slug && <p className="text-xs text-paper/70">/{org.slug}</p>}
                      </td>
                      <td className="px-3 py-3 text-right">{formatCount(org.eventsCount)}</td>
                      <td className="px-3 py-3 text-right font-semibold">{formatCount(org.ticketsSold)}</td>
                      <td className="px-3 py-3 text-right font-semibold text-gold">
                        {formatZarCents(org.grossRevenueCents)}
                      </td>
                      <td className="py-3 pl-3 text-right">
                        <Badge tone={org.payoutStatusSummary.includes("pending") ? "ember" : "moss"}>
                          {org.payoutStatusSummary}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Optional Microsoft Power BI Embed Panel (Collapsible) */}
      <section aria-label="Microsoft Power BI integration" className="card p-5">
        <button
          type="button"
          onClick={() => setEmbedOpen((v) => !v)}
          className="flex w-full items-center justify-between gap-3 text-left"
          aria-expanded={embedOpen}
        >
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-5 w-5 text-gold" />
            <div>
              <h2 className="font-display text-lg">Microsoft Power BI Workspace Embed &amp; Desktop Feed</h2>
              <p className="text-xs text-paper/70">
                Optional live iframe for app.powerbi.com / app.fabric.microsoft.com reports, plus live CSV feed for Power BI Desktop
              </p>
            </div>
          </div>
          {embedOpen ? <ChevronUp className="h-4 w-4 text-paper/70" /> : <ChevronDown className="h-4 w-4 text-paper/70" />}
        </button>

        {embedOpen && (
          <div className="mt-4 space-y-4 border-t border-line/60 pt-4">
            <p className="rounded-xl border border-line/70 bg-page/70 px-3.5 py-2.5 text-xs text-paper/75">
              <strong className="text-gold">Power BI Desktop tip:</strong> Download any CSV above or connect via{" "}
              <code className="rounded bg-white/8 px-1.5 py-0.5 text-[11px]">
                Get Data → Text/CSV
              </code>{" "}
              using <code className="rounded bg-white/8 px-1.5 py-0.5 text-[11px]">/api/v1/admin/bi/export.csv?dataset=revenue&amp;range=30d</code>.
            </p>

            {bi?.superAdmin && (
              <div className="flex flex-col gap-2 sm:flex-row">
                <Input
                  value={embedInput}
                  onChange={(e) => setEmbedInput(e.target.value)}
                  placeholder="https://app.powerbi.com/reportEmbed?reportId=…"
                  aria-label="Microsoft Power BI embed URL"
                  className="text-xs"
                />
                <Button onClick={handleSaveEmbed} disabled={savingEmbed} className="shrink-0">
                  {savingEmbed ? "Saving…" : "Save embed URL"}
                </Button>
              </div>
            )}

            {bi?.powerBiEmbedUrl ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs text-paper/70">
                  <span>Embedded Microsoft Power BI report</span>
                  <a
                    href={bi.powerBiEmbedUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-gold hover:underline"
                  >
                    Open in Power BI <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
                <div className="overflow-hidden rounded-xl border border-line bg-page">
                  <iframe
                    src={bi.powerBiEmbedUrl}
                    title="Azantix Microsoft Power BI Report"
                    className="h-[480px] w-full border-0"
                    sandbox="allow-scripts allow-same-origin allow-popups allow-forms"
                    referrerPolicy="no-referrer"
                  />
                </div>
              </div>
            ) : (
              <p className="text-xs text-paper/70">
                No external Microsoft Power BI report is embedded yet. The native Azantix BI dashboard above stays live with real database numbers.
              </p>
            )}
          </div>
        )}
      </section>

      {/* Preserved Existing Admin Quick Links & Role Notice */}
      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-line/60 pt-4 text-xs text-paper/70">
        <p>
          {bi?.superAdmin || legacyOverview?.superAdmin
            ? "Super admin access: you can refund any amount, approve payouts, configure Power BI embeds, and change platform settings."
            : `Admin access: refunds above ${zar(legacyOverview?.adminRefundLimit ?? 1000)} go to a super admin.`}
        </p>
        {(bi?.superAdmin || legacyOverview?.superAdmin) && (
          <Link href="/admin/artists/onboarding" className="font-semibold text-gold underline">
            Review artist applications
          </Link>
        )}
      </footer>
    </div>
  );
}
