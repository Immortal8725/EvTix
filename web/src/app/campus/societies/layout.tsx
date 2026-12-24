import type { Metadata } from "next";
import type { ReactNode } from "react";
import { pageMeta } from "@/lib/page-meta";

export const metadata: Metadata = pageMeta({
  title: "Campus societies and clubs on Azantix | Azantix",
  description: "Browse campus societies, churches and clubs, join the ones you like and see their events.",
  path: "/campus/societies",
});

export default function SocietiesLayout({ children }: { children: ReactNode }) {
  return children;
}
