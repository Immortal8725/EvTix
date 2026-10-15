"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { cn } from "@/components/ui";
import { DialogHost } from "@/components/dialog";
import { tabsFor } from "@/lib/admin-tabs";
import { useAdmin, type Overview } from "@/lib/admin";

export default function AdminLayout({ children }: { children: ReactNode }) {
  const path = usePathname();
  const { data, error } = useAdmin<Overview>("/api/v1/admin/overview");
  if (error) {
    return (
      <div className="card p-6">
        <p className="font-display text-2xl">Admins only</p>
        <p className="mt-2 text-sm text-paper/60">{error}. Sign in with an admin number, then pick the admin role.</p>
      </div>
    );
  }
  const tabs = tabsFor(!!data?.superAdmin);
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="font-display text-4xl">{data?.superAdmin ? "Super admin" : "Admin"}</h1>
      </div>
      <nav aria-label="Admin sections" className="flex flex-wrap gap-2 border-b border-line pb-3">
        {tabs.map((t) => (
          <Link
            key={t.href}
            href={t.href}
            className={cn(
              "rounded-full px-3 py-1.5 text-sm font-semibold",
              path === t.href ? "bg-gold text-ink" : "bg-white/5 text-paper/75 hover:text-paper",
            )}
          >
            {t.label}
          </Link>
        ))}
      </nav>
      {children}
      <DialogHost />
    </div>
  );
}
