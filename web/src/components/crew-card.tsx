"use client";

import { Badge } from "@/components/ui";
import { zar } from "@/lib/api";
import { crewLabel, isImageLink, type CrewCard } from "@/lib/crew";

/** Crew summary for organisers: approximate area and rounded distance only, no contact details. */
export function CrewSummary({ c, children }: { c: CrewCard; children?: React.ReactNode }) {
  const pics = c.portfolio.filter((p) => isImageLink(p.url)).slice(0, 3);
  return (
    <div className="card space-y-3 p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-display text-xl">{c.name}</p>
          <p className="text-sm text-paper/70">
            {c.kind === "company" ? `Company${c.teamSize ? ` · team of ${c.teamSize}` : ""}` : "Individual"}
            {c.area ? ` · ${c.area}` : ""}
            {c.distanceKm != null ? ` · ~${c.distanceKm} km away` : ""}
          </p>
        </div>
        {c.dayRate != null && <p className="whitespace-nowrap text-sm font-semibold">{zar(c.dayRate)}/day</p>}
      </div>
      {c.headline && <p className="text-sm">{c.headline}</p>}
      <div className="flex flex-wrap gap-1.5">
        {c.roles.map((r) => (
          <Badge key={r} tone="gold">
            {crewLabel(r)}
          </Badge>
        ))}
        {c.psiraRegistered && <Badge tone="moss">PSIRA registered</Badge>}
        {!!c.bookedShifts && <Badge tone="mute">{c.bookedShifts} shift{c.bookedShifts === 1 ? "" : "s"} on Azantix</Badge>}
      </div>
      {pics.length > 0 && (
        <div className="grid grid-cols-3 gap-2">
          {pics.map((p) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={p.id} src={p.url} alt={p.caption ?? "Portfolio"} className="aspect-[4/3] w-full rounded-lg object-cover" loading="lazy" />
          ))}
        </div>
      )}
      {children}
    </div>
  );
}
