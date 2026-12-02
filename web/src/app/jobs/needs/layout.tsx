import type { Metadata } from "next";
import type { ReactNode } from "react";

// Do not inherit the /jobs canonical from the parent layout: each posting is its own URL.
export const metadata: Metadata = { alternates: { canonical: null } };

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
