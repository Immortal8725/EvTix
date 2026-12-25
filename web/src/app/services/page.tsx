import type { Metadata } from "next";
import { Suspense } from "react";
import { ShopsDirectory } from "@/components/shops-directory";

export const metadata: Metadata = {
  title: "Services & Skills | Azantix",
  description: "Find local DJs, photographers, beauty pros, trades, tutors and other skilled service providers across South Africa.",
  alternates: { canonical: "/services" },
};

export default function ServicesPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-4xl py-10 text-sm text-muted">Loading services…</div>}>
      <ShopsDirectory directory="services" />
    </Suspense>
  );
}
