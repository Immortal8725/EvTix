"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { Button, Field, Input, Select, Textarea } from "@/components/ui";
import { PlacePin } from "@/components/place-pin";
import { LocationPinInput } from "@/components/location-pin-input";
import { AzantixVenuePicker } from "@/components/azantix-venue-picker";
import { BannerUpload } from "@/components/banner-upload";
import { TicketTypesEditor } from "@/components/ticket-types-editor";
import { DRAFT_KEY, STEPS, externalProblems, stepProblems } from "@/lib/create-steps";
import { ExternalListingFields } from "@/components/external-listing-fields";
import { money, when } from "@/lib/api";
import { Banner } from "@/components/banner";
import Link from "next/link";
import { campusPayload, omitBlankOptional } from "@/lib/event-payload";
import { ChevronLeft } from "lucide-react";
import { blankTicket, ticketProblems, toPayload, type TicketDraft } from "@/lib/tickets";


export default function NewEvent() {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("nightlife");
  const [venueName, setVenueName] = useState("");
  const [venueAddress, setVenueAddress] = useState("");
  const [city, setCity] = useState("Johannesburg");
  const [startDateTime, setStart] = useState("");
  const [endDateTime, setEnd] = useState("");
  const [ageRestriction, setAge] = useState("none");
  const [bannerImageUrl, setBanner] = useState("");
  const [audience, setAudience] = useState("everyone");
  const [campus, setCampus] = useState("");
  const [attendanceRegister, setAttendanceRegister] = useState(false);
  const [selfCheckin, setSelfCheckin] = useState<"default" | "on" | "off">("default");
  const [activity, setActivity] = useState("");
  const country = "ZA";
  const [pin, setPin] = useState<{ lat: number; lng: number } | null>(null);
  const [mapsUrl, setMapsUrl] = useState<string | null>(null);
  const [tiers, setTiers] = useState<TicketDraft[]>([blankTicket()]);
  // Listing only: the organiser sells the tickets on another site and Azantix links out.
  const [external, setExternal] = useState(false);
  const [dropIn, setDropIn] = useState(false);
  const [repeatRule, setRepeat] = useState("none");
  const [repeatUntil, setRepeatUntil] = useState("");
  const [externalTicketUrl, setExternalUrl] = useState("");
  const [externalTicketLabel, setExternalLabel] = useState("");
  const [externalSourceNote, setExternalNote] = useState("");
  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState(false);

  // Keep the work on this device so a dropped signal or closed tab does not lose it.
  useEffect(() => {
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      if (!raw) return;
      const d = JSON.parse(raw);
      setTitle(d.title || "");
      setDescription(d.description || "");
      setCategory(d.category || "nightlife");
      setVenueName(d.venueName || "");
      setVenueAddress(d.venueAddress || "");
      setCity(d.city || "Johannesburg");
      setStart(d.startDateTime || "");
      setEnd(d.endDateTime || "");
      setAge(d.ageRestriction || "none");
      setBanner(d.bannerImageUrl || "");
      setAudience(d.audience || "everyone");
      setCampus(d.campus || "");
      setActivity(d.activity || "");
      if (d.pin) setPin(d.pin);
      if (Array.isArray(d.tiers) && d.tiers.length) setTiers(d.tiers);
      setExternal(!!d.external);
      setDropIn(!!d.dropIn);
      setRepeat(d.repeatRule || "none");
      setRepeatUntil(d.repeatUntil || "");
      setExternalUrl(d.externalTicketUrl || "");
      setExternalLabel(d.externalTicketLabel || "");
      setExternalNote(d.externalSourceNote || "");
    } catch {
      localStorage.removeItem(DRAFT_KEY);
    }
  }, []);
  useEffect(() => {
    const d = { title, description, category, venueName, venueAddress, city, startDateTime, endDateTime, ageRestriction, bannerImageUrl, audience, campus, activity, pin, tiers, external, dropIn, repeatRule, repeatUntil, externalTicketUrl, externalTicketLabel, externalSourceNote };
    localStorage.setItem(DRAFT_KEY, JSON.stringify(d));
  }, [title, description, category, venueName, venueAddress, city, startDateTime, endDateTime, ageRestriction, bannerImageUrl, audience, campus, activity, pin, tiers, external, dropIn, repeatRule, repeatUntil, externalTicketUrl, externalTicketLabel, externalSourceNote]);

  const draft = { title, description, venueName, city, startDateTime, endDateTime };
  function next() {
    const problems = step === 2 ? ticketCheck() : stepProblems(step, draft);
    if (problems.length) {
      toast.error(problems[0]);
      return;
    }
    setStep((n) => Math.min(STEPS.length - 1, n + 1));
  }
  function ticketCheck() {
    if (repeatRule !== "none" && repeatUntil && repeatUntil < startDateTime.slice(0, 10)) return ["Repeat end must be on or after the first date"];
    if (dropIn) {
      return [];
    }
    return external ? externalProblems(externalTicketUrl, externalTicketLabel) : ticketProblems(tiers);
  }
  const prices = external || dropIn ? [] : tiers.map((t) => Number(t.price)).filter((n) => !Number.isNaN(n));
  const from = prices.length ? Math.min(...prices) : null;

  function activityDate(value: string) {
    return dropIn ? new Date(`${value}+02:00`).toISOString() : new Date(value).toISOString();
  }

  async function save(publish: boolean) {
    const venueCheck = publish && !venueAddress.trim() ? ["Add the venue address"] : [];
    const campusCheck = audience === "campus" && !campus.trim() ? ["Pick the campus for a students-only event"] : [];
    const problems = [...(publish || dropIn ? [...stepProblems(0, draft), ...stepProblems(1, draft), ...venueCheck, ...ticketCheck()] : ticketCheck()), ...campusCheck];
    if (problems.length) {
      toast.error(problems[0]);
      return;
    }
    setSaving(true);
    try {
      const created = await api<{ id: string; slug: string }>("/api/v1/events", {
        method: "POST",
        body: JSON.stringify(omitBlankOptional({
          title,
          description,
          category,
          venueName,
          venueAddress,
          city,
          ...(pin ? { lat: pin.lat, lng: pin.lng } : {}),
          ...(mapsUrl ? { mapsUrl } : {}),
          startDateTime: activityDate(startDateTime),
          endDateTime: activityDate(endDateTime),
          ageRestriction,
          bannerImageUrl,
          audience,
          ...campusPayload(audience, campus),
          attendanceRegister: dropIn ? false : attendanceRegister,
          selfCheckin: dropIn ? false : selfCheckin === "default" ? null : selfCheckin === "on",
          activity,
          country,
          listingType: dropIn ? "drop_in" : external ? "external" : "azantix",
          ...(dropIn ? { repeatRule, repeatUntil: repeatRule === "none" ? null : repeatUntil || null, ticketTypes: [] } : external
            ? { externalTicketUrl: externalTicketUrl.trim(), externalTicketLabel: externalTicketLabel.trim(), externalSourceNote: externalSourceNote.trim(), ticketTypes: [] }
            : { ticketTypes: toPayload(tiers) }),
        }, ["bannerImageUrl", "activity", "ageRestriction"])),
      });
      if (!dropIn && repeatRule !== "none") {
        // Ticketed, free, church and external listings: save the repeat through the series endpoint (no schema change).
        await api(`/api/v1/organizer/events/${created.id}/series`, {
          method: "PUT",
          body: JSON.stringify({ repeatRule, repeatUntil: repeatUntil || null }),
        });
      }
      if (publish) {
        await api(`/api/v1/events/${created.id}/publish`, { method: "PUT" });
      }
      toast.success(publish ? "Live on Azantix" : "Saved as draft");
      localStorage.removeItem(DRAFT_KEY);
      router.push("/organizer");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="-mx-4 -mt-6 w-auto max-w-2xl md:mx-auto">
      {/* Azantix identity: a slim top bar and story-style progress segments, then the form. */}
      <div className="flex min-h-12 items-center gap-1 border-b border-line px-2">
        <Link href="/organizer" aria-label="Back to organiser dashboard" className="inline-flex size-11 items-center justify-center rounded-full hover:bg-input"><ChevronLeft className="size-6" aria-hidden="true" /></Link>
        <h1 className="text-base font-semibold text-paper">Create event</h1>
      </div>
      <div className="space-y-5 px-4 pt-4">
      <nav aria-label="Progress">
        <p className="text-sm text-muted" data-testid="step-label">
          Step {step + 1} of {STEPS.length}: {STEPS[step]}
        </p>
        <ol className="mt-2 flex gap-1.5">
          {STEPS.map((name, i) => (
            <li key={name} className="flex-1">
              <button
                type="button"
                onClick={() => i < step && setStep(i)}
                aria-current={i === step ? "step" : undefined}
                aria-label={`${name}${i < step ? ", done. Go back" : ""}`}
                className={`block h-1 w-full rounded-full ${i <= step ? "bg-gold" : "bg-line"}`}
              />
            </li>
          ))}
        </ol>
      </nav>
      <div className="space-y-4 rounded-2xl border border-line bg-card p-5">
        {step === 0 && (
          <>
            <Field label="Title">
              <Input value={title} onChange={(e) => setTitle(e.target.value)} />
            </Field>
            <Field label="Description">
              <Textarea value={description} onChange={(e) => setDescription(e.target.value)} />
            </Field>
            <div className="grid gap-3 md:grid-cols-2">
              <Field label="Category">
                <Select value={category} onChange={(e) => setCategory(e.target.value)}>
                  {["nightlife", "music", "religious", "community", "sports", "comedy", "festival"].map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </Select>
              </Field>
              <Field label="Age">
                <Select value={ageRestriction} onChange={(e) => setAge(e.target.value)}>
                  <option value="none">All ages</option>
                  <option value="18+">18+</option>
                  <option value="21+">21+</option>
                </Select>
              </Field>
              <Field label="Audience">
                <Select value={audience} onChange={(e) => setAudience(e.target.value)}>
                  <option value="everyone">Everyone (no student details asked)</option>
                  <option value="campus">Students only (verified student profile needed)</option>
                </Select>
              </Field>
              {audience === "campus" && (
                <fieldset className="rounded-xl border p-3 text-sm">
                  <legend className="px-1 font-medium">Institutions (pick at least one)</legend>
                  <div className="flex flex-wrap gap-3">
                    {["Wits", "UCT", "UJ", "UKZN", "Stellenbosch", "UP", "UWC", "Rhodes", "UFS", "NWU", "UNISA", "CPUT", "DUT", "TUT", "NMU", "UL"].map((name) => {
                      const picked = campus.split(",").map((c) => c.trim()).filter(Boolean);
                      return (
                        <label key={name} className="flex items-center gap-1">
                          <input
                            type="checkbox"
                            checked={picked.includes(name)}
                            onChange={(e) =>
                              setCampus((e.target.checked ? [...picked, name] : picked.filter((p) => p !== name)).join(","))
                            }
                          />
                          {name}
                        </label>
                      );
                    })}
                  </div>
                </fieldset>
              )}
              <label className="flex items-start gap-2 rounded-xl border p-3 text-sm">
                <input
                  type="checkbox"
                  className="mt-1"
                  checked={attendanceRegister}
                  onChange={(e) => setAttendanceRegister(e.target.checked)}
                />
                <span>
                  <span className="font-medium">Keep an attendance register</span>
                  <span className="block text-neutral-500">
                    For free or paid events. Holding a ticket is the RSVP, and people are marked present when they scan in
                    at the door or, if self check-in is on, scan the code on your screen or tap the NFC sticker.
                  </span>
                </span>
              </label>
              {attendanceRegister && (
                <Field label="Self check-in (screen code and NFC sticker)">
                  <Select value={selfCheckin} onChange={(e) => setSelfCheckin(e.target.value as "default" | "on" | "off")}>
                    <option value="default">Default: on for free events, off for paid events</option>
                    <option value="on">On</option>
                    <option value="off">Off, scan tickets at the door only</option>
                  </Select>
                </Field>
              )}
              <Field label="Activity">
                <Select value={activity} onChange={(e) => setActivity(e.target.value)}>
                  <option value="">None</option>
                  {["soccer", "drama", "singing", "dance", "debate", "choir"].map((name) => (
                    <option key={name}>{name}</option>
                  ))}
                </Select>
              </Field>
              <BannerUpload value={bannerImageUrl} onChange={setBanner} />
            </div>
          </>
        )}
        {step === 1 && (
          <div className="grid gap-3 md:grid-cols-2">
            <div className="md:col-span-2">
              <AzantixVenuePicker
                onPick={(v) => {
                  setVenueName(v.name);
                  if (v.city) setCity(v.city);
                  setPin(v.latitude != null && v.longitude != null ? { lat: v.latitude, lng: v.longitude } : null);
                  setMapsUrl(v.mapsUrl);
                }}
              />
            </div>
            <Field label="Venue name">
              <Input value={venueName} onChange={(e) => setVenueName(e.target.value)} />
            </Field>
            <Field label="City">
              <Input value={city} onChange={(e) => setCity(e.target.value)} />
            </Field>
            <div className="md:col-span-2">
              <PlacePin city={city} address={venueAddress} onAddress={setVenueAddress} pin={pin} onPin={setPin} />
              <div className="mt-3">
                <LocationPinInput
                  value={{ latitude: pin?.lat ?? null, longitude: pin?.lng ?? null, mapsUrl }}
                  onChange={(next) => {
                    setPin(next.latitude != null && next.longitude != null ? { lat: next.latitude, lng: next.longitude } : null);
                    setMapsUrl(next.mapsUrl);
                  }}
                  venue={venueName}
                  city={city}
                />
              </div>
            </div>
            <Field label="Starts">
              <Input type="datetime-local" value={startDateTime} onChange={(e) => setStart(e.target.value)} />
            </Field>
            <Field label="Ends">
              <Input type="datetime-local" value={endDateTime} onChange={(e) => setEnd(e.target.value)} />
            </Field>
            <p className="text-sm text-muted md:col-span-2">Events are listed in South Africa and priced in rand.</p>
          </div>
        )}
        {step === 2 && (
          <>
            <label className="flex items-start gap-2 rounded-xl border border-line p-3 text-sm">
              <input type="checkbox" className="mt-1" checked={dropIn} onChange={(e) => {
                setDropIn(e.target.checked);
                if (e.target.checked) setExternal(false);
              }} />
              <span><strong>Drop-in activity (no tickets)</strong><br />For services, choir practice, social sport and community meetups. People can see the schedule and show up without booking.</span>
            </label>
            <div className="grid gap-3 sm:grid-cols-2" data-testid="repeat-selector">
              <Field label="Repeat (South African time)">
                  <Select value={repeatRule} onChange={(e) => setRepeat(e.target.value)}>
                    <option value="none">Once</option>
                    <option value="weekly">Every week</option>
                    <option value="daily">Every day</option>
                  </Select>
                </Field>
                {repeatRule !== "none" && <Field label="Last day (optional)">
                  <Input type="date" min={startDateTime.slice(0, 10)} value={repeatUntil} onChange={(e) => setRepeatUntil(e.target.value)} />
                </Field>}
              <p className="text-sm text-muted sm:col-span-2">Works for ticketed gigs, free events, church services and drop-in activities.</p>
            </div>
            {dropIn ? null : <ExternalListingFields
              external={external}
              onExternal={setExternal}
              url={externalTicketUrl}
              onUrl={setExternalUrl}
              label={externalTicketLabel}
              onLabel={setExternalLabel}
              note={externalSourceNote}
              onNote={setExternalNote}
            />}
            {!dropIn && !external && <TicketTypesEditor tickets={tiers} onChange={setTiers} />}
          </>
        )}
        {(step === 3 || step === 4) && (
          <div className="overflow-hidden rounded-2xl border border-line" data-testid="event-preview">
            <Banner src={bannerImageUrl} title={title || "Your event"} className="h-40" />
            <div className="space-y-1 p-4">
              <p className="text-sm text-gold">{startDateTime ? when(new Date(startDateTime).toISOString()) : "Date not set"}</p>
              <p className="font-display text-3xl">{title || "Your event"}</p>
              <p className="text-sm text-muted">{[venueName, venueAddress, city].filter(Boolean).join(" · ")}</p>
              <p className="pt-2 text-sm text-paper/80 line-clamp-3">{description}</p>
              {dropIn ? (
                <p className="pt-2 font-semibold">No tickets needed{repeatRule !== "none" ? ` · Repeats ${repeatRule}` : ""}</p>
              ) : external ? (
                <p className="pt-2 text-sm">
                  <span className="font-semibold">{externalTicketLabel.trim() || "Tickets on the official site"} ↗</span>
                  <span className="block text-muted">Tickets are sold by the organiser, not on Azantix.</span>
                </p>
              ) : (
              <p className="pt-2 font-semibold">{from == null ? "" : from === 0 ? "Free" : `From ${money(from, "ZAR")}`}</p>
              )}
              {!external && !dropIn && <ul className="pt-1 text-sm text-muted">
                {tiers.map((t, i) => (
                  <li key={i}>
                    {t.name || "Ticket"} · {Number(t.price) === 0 ? "Free" : money(Number(t.price) || 0, "ZAR")}
                  </li>
                ))}
              </ul>}
            </div>
          </div>
        )}
        {step === 3 && <p className="text-sm text-muted">This is how explorers will see your event. Go back to change anything.</p>}
        {step === 4 && (
          <p className="text-sm">
            Publishing puts the event live on Azantix straight away. You can still edit it afterwards. Not ready? Save it as a draft.
          </p>
        )}
        <div className="flex flex-wrap gap-3">
          {step > 0 && (
            <Button variant="ghost" onClick={() => setStep((n) => n - 1)}>
              Back
            </Button>
          )}
          <Button variant="ghost" disabled={saving} onClick={() => save(false)}>
            Save draft
          </Button>
          {step < STEPS.length - 1 ? (
            <Button onClick={next}>Next: {STEPS[step + 1]}</Button>
          ) : (
            <Button disabled={saving} onClick={() => save(true)}>
              Publish
            </Button>
          )}
        </div>
      </div>
      {step < 3 && (
        <aside aria-label="Live preview" className="text-sm text-muted">
          Live preview: <span className="text-paper">{title || "Your event"}</span>
          {venueName ? ` · ${venueName}` : ""}
          {startDateTime ? ` · ${when(new Date(startDateTime).toISOString())}` : ""}
          {from != null ? ` · ${from === 0 ? "Free" : `From ${money(from, "ZAR")}`}` : ""}
        </aside>
      )}
    </div>
    </div>
  );
}
