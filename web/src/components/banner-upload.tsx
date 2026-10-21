"use client";

import { useState } from "react";
import { toast } from "sonner";
import { upload } from "@/lib/api";
import { bannerLinkOk, photoProblem } from "@/lib/media";
import { Field, Input } from "@/components/ui";

/** Upload a banner from the device, or paste a link. eventId attaches it to an existing event straight away. */
export function BannerUpload({ value, onChange, eventId }: { value: string; onChange: (url: string) => void; eventId?: string }) {
  const [busy, setBusy] = useState(false);

  async function pick(file: File | undefined) {
    const problem = photoProblem(file);
    if (problem || !file) {
      toast.error(problem || "Choose a photo to upload");
      return;
    }
    setBusy(true);
    try {
      const path = eventId ? `/api/v1/organizer/events/${eventId}/banner` : "/api/v1/organizer/media/banner";
      const r = await upload<{ url: string }>(path, file);
      onChange(r.url);
      toast.success(eventId ? "Banner updated" : "Banner uploaded");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2 md:col-span-2" data-testid="banner-upload">
      <span className="text-xs uppercase tracking-[0.18em] text-paper/70">Event banner</span>
      {value ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={value} alt="Banner preview" className="h-40 w-full rounded-2xl border border-[var(--line)] object-cover" />
      ) : (
        <div className="grid h-40 place-items-center rounded-2xl border border-dashed border-[var(--line)] text-sm text-muted">
          No banner yet. A wide photo (about 1600 × 900) works best.
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <label className="inline-flex cursor-pointer items-center justify-center rounded-full bg-gold px-5 py-2.5 text-sm font-semibold text-ink hover:bg-gold-hover">
          {busy ? "Uploading…" : value ? "Change photo" : "Upload photo"}
          <input type="file" accept="image/jpeg,image/png" className="hidden" disabled={busy}
            onChange={(e) => pick(e.target.files?.[0])} />
        </label>
        {value && (
          <button type="button" className="text-sm text-gold underline" onClick={() => onChange("")}>Remove</button>
        )}
        <span className="text-xs text-muted">JPG or PNG, up to 10 MB. We remove location data from photos.</span>
      </div>
      <Field label="Or paste a banner link">
        <Input value={value} placeholder="https://" onChange={(e) => onChange(e.target.value)}
          aria-invalid={!bannerLinkOk(value)} />
      </Field>
      {!bannerLinkOk(value) && <p className="text-xs text-red-500">Use a full https:// link</p>}
    </div>
  );
}
