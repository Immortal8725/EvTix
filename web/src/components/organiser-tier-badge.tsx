"use client";

import { BadgeCheck, Crown } from "lucide-react";
import { tierBadgeMeta, type OrganizerTier } from "@/lib/organizer-tiers";

type Props = {
  tier?: OrganizerTier | string | null;
  size?: "sm" | "md";
  compact?: boolean;
};

/**
 * Reusable Azantix Organiser Tier emblem.
 * - TIER_1: Silver verified tick pill
 * - TIER_2: Azantix Gold verified tick pill
 * - TIER_3: Black & Gold Premier Crown emblem
 */
export function OrganiserTierBadge({ tier, size = "sm", compact = false }: Props) {
  const meta = tierBadgeMeta(tier);
  if (!meta.show) return null;

  const pad = size === "md" ? "px-2.5 py-1 text-xs gap-1.5" : "px-2 py-0.5 text-[11px] gap-1";
  const iconSize = size === "md" ? "size-3.5" : "size-3";
  const text = compact ? meta.shortLabel : meta.label;

  if (meta.emblem === "SILVER_TICK") {
    return (
      <span
        title={meta.label}
        className={`inline-flex items-center rounded-full border border-slate-400/60 bg-slate-400/20 font-semibold text-paper ${pad}`}
      >
        <BadgeCheck className={`${iconSize} text-slate-400`} aria-hidden="true" />
        <span>{text}</span>
      </span>
    );
  }

  if (meta.emblem === "GOLD_TICK") {
    return (
      <span
        title={meta.label}
        className={`inline-flex items-center rounded-full border border-gold/60 bg-gold/15 font-semibold text-[var(--gold-text)] ${pad}`}
      >
        <BadgeCheck className={`${iconSize} text-gold`} aria-hidden="true" />
        <span>{text}</span>
      </span>
    );
  }

  return (
    <span
      title={meta.label}
      className={`inline-flex items-center rounded-full border border-gold bg-[#14110b] font-semibold text-[#C5A880] shadow-sm ${pad}`}
    >
      <Crown className={`${iconSize} text-[#C5A880]`} aria-hidden="true" />
      <span>{text}</span>
    </span>
  );
}
