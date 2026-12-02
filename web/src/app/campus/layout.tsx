import type { Metadata } from "next";
import type { ReactNode } from "react";
import { pageMeta } from "@/lib/page-meta";

// /campus itself is a client page, so its metadata lives here. Sub-pages set their own.
export const metadata: Metadata = pageMeta({
  title: "Campus events in South Africa: societies, church and free events | Azantix",
  description: "Find society events, church and fellowship nights and free events at South African campuses, with student prices on tickets.",
  path: "/campus",
});

export default function CampusLayout({ children }: { children: ReactNode }) {
  return children;
}
