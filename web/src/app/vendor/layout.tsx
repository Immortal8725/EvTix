import type { Metadata } from "next";
import type { ReactNode } from "react";
import { ROBOTS_INDEX } from "@/lib/robots";

export const metadata: Metadata = {
  title: { absolute: "Sell food and goods at events: vendor portal | Azantix" },
  description: "Apply as a vendor to trade at events listed on Azantix, and manage your stall applications in one place.",
  alternates: { canonical: "/vendor" },
  robots: ROBOTS_INDEX,
  openGraph: { title: "Sell food and goods at events: vendor portal | Azantix", description: "Apply as a vendor to trade at events listed on Azantix, and manage your stall applications in one place.", url: "/vendor", type: "website", siteName: "Azantix", locale: "en_ZA" },
};

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
