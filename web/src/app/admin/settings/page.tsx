"use client";

import { askText } from "@/components/dialog";
import { Button } from "@/components/ui";
import { zar } from "@/lib/api";
import { adminAction, useAdmin } from "@/lib/admin";

const LABELS: Record<string, string> = {
  fee_percentage: "Platform fee (fraction, 0.03 = 3%)",
  fee_fixed: "Fixed fee per order (R)",
  admin_refund_limit: "Admin refund limit (R)",
  payout_rolling_hours: "Payout delay (hours)",
  payment_providers: "Payment providers",
  countries: "Countries",
  cities: "Cities",
};

type Settings = { settings: Record<string, unknown>; providersLive: Record<string, boolean> };
type Finance = { totals: { grossPaid: number; platformFees: number; paidOrders: number; refunded: number } };

export default function SettingsPage() {
  const { data, reload } = useAdmin<Settings>("/api/v1/super/settings");
  const { data: fin } = useAdmin<Finance>("/api/v1/super/finance");
  const t = fin?.totals;
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section className="space-y-3">
        <h2 className="font-display text-2xl">Platform settings</h2>
        {Object.entries(data?.settings ?? {}).map(([k, v]) => (
          <div key={k} className="card flex items-center justify-between gap-3 p-4">
            <div>
              <p className="font-semibold">{LABELS[k] ?? k}</p>
              <p className="text-sm text-paper/70">{typeof v === "object" ? JSON.stringify(v) : String(v)}</p>
            </div>
            <Button
              variant="ghost"
              onClick={async () => {
                const nv = await askText(LABELS[k] ?? k, { label: "New value", initial: typeof v === "object" ? JSON.stringify(v) : String(v), confirmLabel: "Save" });
                if (nv != null && (await adminAction("PUT", "/api/v1/super/settings", { [k]: nv }, "Setting saved"))) reload();
              }}
            >
              Edit
            </Button>
          </div>
        ))}
        <h3 className="pt-2 text-sm font-semibold uppercase tracking-wide text-paper/70">Payment providers live</h3>
        <ul className="text-sm">
          {Object.entries(data?.providersLive ?? {}).map(([k, on]) => (
            <li key={k}>
              {k}: {on ? "on" : "off"}
            </li>
          ))}
        </ul>
      </section>
      <section className="space-y-3">
        <h2 className="font-display text-2xl">Financial report</h2>
        <div className="grid grid-cols-2 gap-3">
          {[
            ["Gross paid", zar(t?.grossPaid)],
            ["Platform fees", zar(t?.platformFees)],
            ["Paid orders", `${t?.paidOrders ?? 0}`],
            ["Refunded", zar(t?.refunded)],
          ].map(([l, v]) => (
            <div key={l} className="card p-4">
              <p className="text-xs uppercase tracking-wide text-paper/70">{l}</p>
              <p className="mt-1 font-display text-2xl">{v}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
