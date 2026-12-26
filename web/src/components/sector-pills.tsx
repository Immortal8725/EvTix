"use client";

import Link from "next/link";
import { CalendarDays, Church, Scissors, Store, UtensilsCrossed, type LucideIcon } from "lucide-react";
import { SECTORS, sectorBySlug, type SectorIcon, type SectorSlug } from "@/lib/sectors";

const ICONS: Record<SectorIcon, LucideIcon> = {
  calendar: CalendarDays,
  utensils: UtensilsCrossed,
  scissors: Scissors,
  store: Store,
  church: Church,
};

export const sectorPill = (on: boolean) =>
  "inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition-colors " +
  (on
    ? "border-gold bg-gold/15 text-[var(--gold-text)]"
    : "border-line bg-[var(--surface)] text-paper hover:border-gold");

/**
 * Two-level sector browsing with zero clutter:
 * row 1 = All + the 5 sectors (horizontal scroll on phones, Rich Gold when active);
 * row 2 = the chosen sector's sub-categories, one tap to filter.
 * Pass hrefFor to render the pills as links (Explore), otherwise they are buttons.
 */
export function SectorPills({
  sector,
  subCategory,
  onSector,
  onSubCategory,
  hrefFor,
  label = "Sectors",
}: {
  sector: SectorSlug | "";
  subCategory: string;
  onSector?: (s: SectorSlug | "") => void;
  onSubCategory?: (sub: string) => void;
  hrefFor?: (s: SectorSlug | "", sub: string) => string;
  label?: string;
}) {
  const active = sectorBySlug(sector);
  const top = (s: SectorSlug | "", text: string, Icon?: LucideIcon) => {
    const on = sector === s;
    const cls = sectorPill(on);
    const inner = (
      <>
        {Icon && <Icon className="size-3.5" aria-hidden="true" />}
        {text}
      </>
    );
    if (hrefFor) {
      return (
        <Link key={s || "all"} href={hrefFor(s, "")} aria-current={on ? "page" : undefined} className={cls}>
          {inner}
        </Link>
      );
    }
    return (
      <button key={s || "all"} type="button" role="tab" aria-selected={on} onClick={() => onSector?.(on && s ? "" : s)} className={cls}>
        {inner}
      </button>
    );
  };
  const sub = (slug: string, text: string) => {
    const on = subCategory === slug;
    const cls = sectorPill(on);
    if (hrefFor) {
      return (
        <Link key={slug} href={hrefFor(sector, on ? "" : slug)} aria-current={on ? "page" : undefined} className={cls}>
          {text}
        </Link>
      );
    }
    return (
      <button key={slug} type="button" aria-pressed={on} onClick={() => onSubCategory?.(on ? "" : slug)} className={cls}>
        {text}
      </button>
    );
  };
  return (
    <div className="space-y-2" data-testid="sector-pills">
      <div className="overflow-x-auto [scrollbar-width:none]" role={hrefFor ? undefined : "tablist"} aria-label={label}>
        <div className="flex w-max items-center gap-1.5 pb-0.5">
          {top("", "All")}
          {SECTORS.map((s) => top(s.slug, s.label, ICONS[s.icon]))}
        </div>
      </div>
      {active && (
        <div className="overflow-x-auto [scrollbar-width:none]" aria-label={active.label + " sub-categories"} data-testid="subcategory-pills">
          <div className="flex w-max items-center gap-1.5 pb-0.5">
            {sub("", "All " + active.shortLabel)}
            {active.subcategories.map((x) => sub(x.slug, x.label))}
          </div>
        </div>
      )}
    </div>
  );
}

/** Subtle sector / sub-category pill shown on cards. */
export function SectorTag({ text }: { text: string }) {
  if (!text) return null;
  return (
    <span className="inline-flex max-w-full items-center truncate rounded-full border border-gold/40 bg-gold/10 px-2 py-0.5 text-[10px] font-semibold text-[var(--gold-text)]">
      {text}
    </span>
  );
}
