import type { Metadata } from "next";
import type { ReactNode } from "react";
import { ROBOTS_INDEX } from "@/lib/robots";

export const metadata: Metadata = {
  title: { absolute: "Event crew jobs in South Africa: register and get hired | Azantix" },
  description: "Register as event crew on Azantix. When an organiser has a show they hire you or post a call, and you show interest for a role and a shift.",
  alternates: { canonical: "/jobs" },
  robots: ROBOTS_INDEX,
  openGraph: { title: "Event crew jobs in South Africa: register and get hired | Azantix", description: "Register as event crew on Azantix. When an organiser has a show they hire you or post a call, and you show interest for a role and a shift.", url: "/jobs", type: "website", siteName: "Azantix", locale: "en_ZA" },
};

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
