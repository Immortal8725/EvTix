import type { Metadata } from "next";
import type { ReactNode } from "react";
import { pageMeta } from "@/lib/page-meta";

// /o/{slug} is the short link for an organiser. The page search should list is /organiser/{slug}.
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  return pageMeta({
    title: "Organiser on Azantix | Azantix",
    description: "Events and tickets from this organiser on Azantix.",
    path: `/organiser/${encodeURIComponent(slug)}`,
  });
}

export default function OrganiserShortLayout({ children }: { children: ReactNode }) {
  return children;
}
