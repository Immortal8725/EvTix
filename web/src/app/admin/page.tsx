"use client";

import Link from "next/link";
import { zar } from "@/lib/api";
import { useAdmin, type Overview } from "@/lib/admin";

function Kpi({ label, value, href, alert }: { label: string; value: string; href?: string; alert?: boolean }) {
  const body = (
    <div className={`card p-4 ${alert ? "ring-1 ring-ember" : ""}`}>
      <p className="text-xs uppercase tracking-wide text-paper/70">{label}</p>
      <p className="mt-1 font-display text-3xl">{value}</p>
    </div>
  );
  return href ? <Link href={href}>{body}</Link> : body;
}

/** Admin dashboard: counts only, no personal details. */
export default function AdminDashboard() {
  const { data: d } = useAdmin<Overview>("/api/v1/admin/overview");
  if (!d) return <p className="text-paper/70">Loading…</p>;
  return (
    <div className="space-y-4">
      {d.superAdmin && <Link href="/admin/artists/onboarding" className="inline-block text-gold underline">Review artist applications</Link>}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        <Kpi label="Pending applications" value={`${d.pendingOrganisers}`} href="/admin/applications" alert={d.pendingOrganisers > 0} />
        <Kpi label="Open reports" value={`${d.openReports}`} href="/admin/reports" alert={d.openReports > 0} />
        <Kpi
          label="Payouts awaiting"
          value={d.superAdmin ? `${d.pendingPayouts ?? 0}` : "—"}
          href={d.superAdmin ? "/admin/payouts" : undefined}
          alert={d.superAdmin && (d.pendingPayouts ?? 0) > 0}
        />
        <Kpi label="Orders today" value={`${d.todayOrders}`} />
        <Kpi label="Sales today" value={zar(d.todaySales)} />
        <Kpi label="Active events" value={`${d.activeEvents ?? d.liveEvents}`} href="/admin/events" />
      </div>
      <p className="text-sm text-paper/70">
        {d.superAdmin
          ? "You can refund any amount, approve payouts and change platform settings."
          : `Refunds above ${zar(d.adminRefundLimit)} go to a super admin.`}
      </p>
    </div>
  );
}
