import type { Metadata } from "next";
import type { ReactNode } from "react";
import { ROBOTS_INDEX } from "@/lib/robots";

export const metadata: Metadata = {
  title: { absolute: "Affiliate programme: earn by sharing events | Azantix" },
  description: "Join the Azantix affiliate programme, share your link to events and track what you earn.",
  alternates: { canonical: "/affiliate" },
  robots: ROBOTS_INDEX,
  openGraph: { title: "Affiliate programme: earn by sharing events | Azantix", description: "Join the Azantix affiliate programme, share your link to events and track what you earn.", url: "/affiliate", type: "website", siteName: "Azantix", locale: "en_ZA" },
};

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
