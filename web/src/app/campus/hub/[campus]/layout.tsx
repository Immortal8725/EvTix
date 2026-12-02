import type { Metadata } from "next";
import type { ReactNode } from "react";
import { pageMeta } from "@/lib/page-meta";

export async function generateMetadata({ params }: { params: Promise<{ campus: string }> }): Promise<Metadata> {
  const { campus } = await params;
  const name = decodeURIComponent(campus).slice(0, 60);
  return pageMeta({
    title: `${name} campus hub: societies and events | Azantix`,
    description: `Society events, church and free events and attendance registers for ${name}, in one place.`,
    path: `/campus/hub/${encodeURIComponent(name)}`,
  });
}

export default function HubLayout({ children }: { children: ReactNode }) {
  return children;
}
