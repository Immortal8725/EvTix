"use client";

import { money } from "@/lib/api";

export function StickyTickets({ from, currency }: { from: number | null; currency: string }) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-[#A08050] bg-[#0B0B0B]/95 px-4 py-3 backdrop-blur md:hidden">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
        <p className="text-sm font-medium text-[#E8D3A8]">
          {from == null ? "Tickets" : `From ${money(from, currency)}`}
        </p>
        <a href="#tickets" className="rounded-full bg-gold px-5 py-2.5 text-sm font-semibold text-ink">
          Get tickets
        </a>
      </div>
    </div>
  );
}
