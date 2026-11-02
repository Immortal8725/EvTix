import type { Metadata } from "next";
import { ROBOTS_NOINDEX } from "@/lib/robots";

export const metadata: Metadata = { title: "Write · Azantix blog", robots: ROBOTS_NOINDEX };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
