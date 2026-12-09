import type { Metadata } from "next";
import type { ReactNode } from "react";
import { ROBOTS_NOINDEX } from "@/lib/robots";

// Signed-in or personal screen: keep it out of search results (links still followed).
export const metadata: Metadata = { title: { absolute: "Start a stokvel pool | Azantix" }, robots: ROBOTS_NOINDEX };

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
