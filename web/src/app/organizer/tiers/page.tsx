import type { Metadata } from "next";
import { Suspense } from "react";
import { OrganizerTiersHub } from "@/components/organizer-tiers-hub";

export const metadata: Metadata = {
  title: "Organiser Tiers, Emblems & Insights | Azantix",
  description:
    "Compare Azantix Organiser Tiers 1–3, verified Silver, Gold & Premier Crown emblems, partner Shop limits, and POPIA-safe audience insights.",
  alternates: { canonical: "/organizer/tiers" },
};

export default function OrganizerTiersPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-5xl py-10 text-sm text-muted">Loading organiser tiers…</div>}>
      <OrganizerTiersHub />
    </Suspense>
  );
}
