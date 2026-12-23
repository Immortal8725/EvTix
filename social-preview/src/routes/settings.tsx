import { createFileRoute } from "@tanstack/react-router";
import { Shell } from "@/components/azantix/shell";
import type { MarginPaidBy } from "@/lib/azantix/money";
import { sessionPerson, useAz } from "@/lib/azantix/store";

export const Route = createFileRoute("/settings")({ component: SettingsPage });

const PAYERS: { id: MarginPaidBy; label: string }[] = [
  { id: "organiser", label: "Organiser pays" },
  { id: "crew", label: "Crew pays" },
  { id: "split", label: "Split" },
];

function SettingsPage() {
  const settings = useAz((s) => s.settings);
  const update = useAz((s) => s.updateSettings);
  const person = useAz(sessionPerson);

  if (!person?.superAdmin) {
    return (
      <Shell>
        <p className="px-4 py-8 text-sm text-muted">Platform rates are for a superadmin. Sign in as 0820000001.</p>
      </Shell>
    );
  }

  return (
    <Shell>
      <div className="space-y-5 px-4 py-5">
        <div>
          <p className="text-xs font-semibold tracking-widest text-gold uppercase">Superadmin</p>
          <h1 className="font-display text-4xl">Platform rates</h1>
          <p className="mt-1 text-sm text-muted">
            Every share lives here so it can change without a release. This demo stores the values on your device.
          </p>
        </div>

        <label className="block text-sm">
          Crew margin ({settings.crewMarginPercent}%)
          <input
            type="range"
            min={0}
            max={25}
            value={settings.crewMarginPercent}
            onChange={(e) => update({ crewMarginPercent: Number(e.target.value) })}
            className="mt-2 w-full"
          />
        </label>

        <fieldset className="space-y-2">
          <legend className="text-sm">Who pays the crew margin</legend>
          <div className="flex flex-wrap gap-2">
            {PAYERS.map((payer) => (
              <button
                key={payer.id}
                type="button"
                aria-pressed={settings.crewMarginPaidBy === payer.id}
                onClick={() => update({ crewMarginPaidBy: payer.id })}
                className={`min-h-11 rounded-full px-4 text-sm font-semibold ${
                  settings.crewMarginPaidBy === payer.id ? "bg-gold text-ink" : "border border-line"
                }`}
              >
                {payer.label}
              </button>
            ))}
          </div>
        </fieldset>

        <label className="block text-sm">
          Ticket fee ({settings.ticketFeePercent}%)
          <input
            type="range"
            min={0}
            max={15}
            value={settings.ticketFeePercent}
            onChange={(e) => update({ ticketFeePercent: Number(e.target.value) })}
            className="mt-2 w-full"
          />
        </label>

        <label className="block text-sm">
          Escrow release ({settings.escrowReleaseHours} hours after the event)
          <input
            type="range"
            min={0}
            max={72}
            step={6}
            value={settings.escrowReleaseHours}
            onChange={(e) => update({ escrowReleaseHours: Number(e.target.value) })}
            className="mt-2 w-full"
          />
        </label>

        <p className="text-sm text-muted">
          Open a gig to see the organiser charge, crew payout, and margin update with these settings.
        </p>
      </div>
    </Shell>
  );
}
