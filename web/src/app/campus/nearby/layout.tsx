import type { Metadata } from "next";
import type { ReactNode } from "react";
import { pageMeta } from "@/lib/page-meta";

export const metadata: Metadata = pageMeta({
  title: "Events map: what's on near you in South Africa | Azantix",
  description: "A map and heat map of upcoming events across South Africa. Open it on all locations, or choose Near me to see what is close.",
  path: "/campus/nearby",
});

export default function NearbyLayout({ children }: { children: ReactNode }) {
  return children;
}
