import type { Metadata } from "next";
import { Suspense } from "react";
import { ShopsDirectory } from "@/components/shops-directory";

export const metadata: Metadata = {
  title: "Shops, Services & Urgent Catering | Azantix",
  description: "Find rated food menus with add-ons, local service price lists, and urgent event catering across South Africa.",
  alternates: { canonical: "/shops" },
};

export default function ShopsPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-4xl py-10 text-sm text-muted">Loading shops…</div>}>
      <ShopsDirectory />
    </Suspense>
  );
}
