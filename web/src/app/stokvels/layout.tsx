import type { Metadata } from "next";
import type { ReactNode } from "react";
import { ROBOTS_INDEX } from "@/lib/robots";

export const metadata: Metadata = {
  title: { absolute: "Stokvel ticket pools: save for event tickets as a group | Azantix" },
  description: "Pool EFT and 1Voucher with friends over weeks. When the pot reaches face value, buy your event tickets as a group on Azantix.",
  alternates: { canonical: "/stokvels" },
  robots: ROBOTS_INDEX,
  openGraph: { title: "Stokvel ticket pools: save for event tickets as a group | Azantix", description: "Pool EFT and 1Voucher with friends over weeks. When the pot reaches face value, buy your event tickets as a group on Azantix.", url: "/stokvels", type: "website", siteName: "Azantix", locale: "en_ZA" },
};

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
