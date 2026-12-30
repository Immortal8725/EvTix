"use client";

import { useMemo, useState } from "react";
import { Badge, Button } from "@/components/ui";
import { VerifiedBadge } from "@/components/verified-badge";
import { adminAction, useAdmin } from "@/lib/admin";

type Row = {
  id: string;
  name: string;
  slug?: string | null;
  city?: string | null;
  shopType?: string | null;
  sector?: string | null;
  status?: string | null;
  active?: boolean;
  isVerified: boolean;
  verifiedAt?: string | null;
};

const SECTOR_LABEL: Record<string, string> = {
  events: "Events & Activities",
  restaurants: "Restaurant or Lounge",
  services: "Service",
  shops: "Shop",
  churches: "Church or Ministry",
};

const TYPE_LABEL: Record<string, string> = {
  FOOD_MENU: "Restaurant or Lounge",
  CATERING: "Catering",
  SERVICES: "Service",
  PRODUCTS: "Shop",
};

/** Admin-only: switch the Rich Gold Verified badge on or off for shops and organisers. */
export default function VerifiedBadgesAdmin() {
  const { data, error, reload } = useAdmin<{ shops: Row[]; organisers: Row[] }>("/api/v1/admin/verified");
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  const match = (r: Row) => !q.trim() || (r.name + " " + (r.city ?? "")).toLowerCase().includes(q.trim().toLowerCase());
  const shops = useMemo(() => (data?.shops ?? []).filter(match), [data, q]);
  const organisers = useMemo(() => (data?.organisers ?? []).filter(match), [data, q]);

  async function toggle(kind: "shops" | "organizers", r: Row) {
    setBusy(r.id);
    const ok = await adminAction(
      "PATCH",
      "/api/v1/admin/" + kind + "/" + r.id + "/verify",
      { verified: !r.isVerified },
      r.isVerified ? r.name + " is no longer verified" : r.name + " is now verified",
    );
    setBusy(null);
    if (ok) reload();
  }

  const list = (kind: "shops" | "organizers", rows: Row[], empty: string) => (
    <div className="space-y-2">
      {data && rows.length === 0 && <p className="text-sm text-paper/70">{empty}</p>}
      {rows.map((r) => (
        <div key={r.id} className="card flex flex-wrap items-center justify-between gap-3 p-4" data-testid="verified-admin-row">
          <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-1.5 font-semibold">
              {r.name}
              <VerifiedBadge verified={r.isVerified} />
            </p>
            <p className="text-sm text-paper/70">
              {kind === "shops"
                ? [SECTOR_LABEL[r.sector ?? ""] ?? TYPE_LABEL[r.shopType ?? ""] ?? "Listing", r.city || "South Africa", r.active === false ? "Hidden" : null]
                    .filter(Boolean)
                    .join(" · ")
                : ["Organiser", (r.status ?? "").replace("_", " ")].filter(Boolean).join(" · ")}
              {r.isVerified && r.verifiedAt ? " · Verified " + new Date(r.verifiedAt).toLocaleDateString("en-ZA") : ""}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {r.isVerified ? <Badge tone="gold">Verified</Badge> : <Badge tone="mute">Not verified</Badge>}
            <Button
              variant={r.isVerified ? "ghost" : undefined}
              disabled={busy === r.id}
              aria-pressed={r.isVerified}
              aria-label={(r.isVerified ? "Unverify " : "Verify ") + r.name}
              onClick={() => toggle(kind, r)}
            >
              {r.isVerified ? "Unverify" : "Verify"}
            </Button>
          </div>
        </div>
      ))}
    </div>
  );

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-display text-2xl">Verified badges</h2>
        <p className="text-sm text-paper/70">
          Give trusted Restaurants, Shops, Services, Churches and Organisers the Rich Gold Verified check. Only admins can change it.
        </p>
      </div>
      {error && <p className="text-sm text-danger">{error}</p>}
      <input
        type="search"
        aria-label="Search by name or city"
        placeholder="Search by name or city"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        className="w-full rounded-xl border border-line bg-transparent p-3 text-sm"
      />
      <section className="space-y-2" aria-labelledby="verified-shops">
        <h3 id="verified-shops" className="font-display text-xl">Restaurants, Shops, Services &amp; Churches</h3>
        {list("shops", shops, "No listings found.")}
      </section>
      <section className="space-y-2" aria-labelledby="verified-organisers">
        <h3 id="verified-organisers" className="font-display text-xl">Organisers</h3>
        {list("organizers", organisers, "No organisers found.")}
      </section>
    </div>
  );
}
