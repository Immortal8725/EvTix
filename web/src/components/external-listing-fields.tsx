"use client";

import { Field, Input, Textarea } from "@/components/ui";

type Props = {
  external: boolean;
  onExternal: (v: boolean) => void;
  url: string;
  onUrl: (v: string) => void;
  label: string;
  onLabel: (v: string) => void;
  note: string;
  onNote: (v: string) => void;
  /** Editing a live event that already sells Azantix tickets: switching is refused by the server, so we explain it. */
  locked?: boolean;
};

/** Create/edit choice: sell on Azantix, or only list the event and link to the official seller. */
export function ExternalListingFields({ external, onExternal, url, onUrl, label, onLabel, note, onNote, locked }: Props) {
  return (
    <div className="space-y-3">
      <fieldset className="space-y-2 rounded-xl border border-line p-3 text-sm">
        <legend className="px-1 font-medium">Where are tickets sold?</legend>
        <label className="flex items-start gap-2">
          <input type="radio" name="listing-type" className="mt-1" checked={!external} onChange={() => onExternal(false)} disabled={locked} />
          <span>
            <span className="font-medium">On Azantix</span>
            <span className="block text-muted">You set the ticket types and explorers pay on Azantix.</span>
          </span>
        </label>
        <label className="flex items-start gap-2">
          <input type="radio" name="listing-type" className="mt-1" checked={external} onChange={() => onExternal(true)} disabled={locked} />
          <span>
            <span className="font-medium">Somewhere else, just list it</span>
            <span className="block text-muted">
              The event shows on Azantix with a button to the official ticket seller. Azantix doesn&apos;t sell or check these
              tickets, and the page says so.
            </span>
          </span>
        </label>
        {locked && <p className="text-xs text-muted">People already have Azantix tickets for this event, so it can&apos;t become a listing.</p>}
      </fieldset>
      {external && (
        <div className="grid gap-3">
          <Field label="Official ticket link (https://)">
            <Input type="url" inputMode="url" placeholder="https://www.ticketpro.co.za/…" value={url} onChange={(e) => onUrl(e.target.value)} />
          </Field>
          <Field label="Button label">
            <Input maxLength={80} placeholder="Tickets on Ticketpro" value={label} onChange={(e) => onLabel(e.target.value)} />
          </Field>
          <Field label="Where the details come from (optional, shown on the page)">
            <Textarea maxLength={300} placeholder="Organiser's website, 28 Nov 2026" value={note} onChange={(e) => onNote(e.target.value)} />
          </Field>
          <p className="text-xs text-muted">
            Use the organiser&apos;s own ticket page, not a reseller. Ask the organiser before you use their poster where you can.
            Listings don&apos;t send follower or city alerts.
          </p>
        </div>
      )}
    </div>
  );
}
