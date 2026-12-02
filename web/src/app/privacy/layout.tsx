import type { Metadata } from "next";
import type { ReactNode } from "react";
import { ROBOTS_INDEX } from "@/lib/robots";

export const metadata: Metadata = {
  title: { absolute: "Privacy notice (POPIA) | Azantix" },
  description: "How Azantix collects, uses and protects personal information under POPIA when you buy, sell or scan event tickets.",
  alternates: { canonical: "/privacy" },
  robots: ROBOTS_INDEX,
  openGraph: { title: "Privacy notice (POPIA) | Azantix", description: "How Azantix collects, uses and protects personal information under POPIA when you buy, sell or scan event tickets.", url: "/privacy", type: "website", siteName: "Azantix", locale: "en_ZA" },
};

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
