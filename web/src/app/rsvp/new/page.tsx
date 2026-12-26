"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { isSector, sectorBySlug, type SectorSlug } from "@/lib/sectors";
import { LocationPinInput, EMPTY_PIN, type LocationPinValue } from "@/components/location-pin-input";
import { AzantixVenuePicker } from "@/components/azantix-venue-picker";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  Plus,
  Send,
  Sparkles,
  Trash2,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { PhotoPicker } from "@/components/photo-picker";
import { getToken } from "@/lib/api";
import {
  buildInviteUrl,
  buildPresetTables,
  buildWhatsAppShareUrl,
  createRsvpGathering,
  inviteRsvpFriends,
  parseHandlesInput,
  type RsvpDetailResponse,
  type RsvpTableSpec,
  type RsvpVisibility,
} from "@/lib/rsvp";

export default function NewRsvpPage() {
  const router = useRouter();
  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Step 1: Details
  const [posterUrl, setPosterUrl] = useState("");
  const [photoBusy, setPhotoBusy] = useState(false);
  const [title, setTitle] = useState("");
  const [eventDate, setEventDate] = useState("");
  const [venueName, setVenueName] = useState("");
  const [city, setCity] = useState("");
  const [pinValue, setPinValue] = useState<LocationPinValue>(EMPTY_PIN);
  const [themeLabel, setThemeLabel] = useState("");
  const [description, setDescription] = useState("");
  const [visibility, setVisibility] = useState<RsvpVisibility>("INVITE_ONLY");

  // Step 2: Tables
  const [tables, setTables] = useState<RsvpTableSpec[]>(() => buildPresetTables(4, 8));
  const [seatingMode, setSeatingMode] = useState<"PICK_YOUR_OWN" | "HOST_ASSIGNED">("PICK_YOUR_OWN");
  const [maxCapacity, setMaxCapacity] = useState("");
  const [saving, setSaving] = useState(false);

  // Step 3: Created + Invite friends
  const [created, setCreated] = useState<RsvpDetailResponse | null>(null);
  const [handlesRaw, setHandlesRaw] = useState("");
  const [inviting, setInviting] = useState(false);
  const [invitedList, setInvitedList] = useState<string[]>([]);

  // Sector-first create flow: ?sector=events (Event or RSVP) or ?sector=churches (Church or Ministry).
  const [sectorChoice, setSectorChoice] = useState<SectorSlug | "">("");
  const [subCategoryChoice, setSubCategoryChoice] = useState("");
  const [serviceSchedule, setServiceSchedule] = useState("");
  useEffect(() => {
    const raw = (new URLSearchParams(window.location.search).get("sector") || "").toLowerCase();
    if (isSector(raw) && (raw === "events" || raw === "churches")) setSectorChoice(raw);
  }, []);
  const isChurch = sectorChoice === "churches";

  function applyPreset(count: number, seats: number) {
    setTables(buildPresetTables(count, seats));
  }

  function updateTable(idx: number, patch: Partial<RsvpTableSpec>) {
    setTables((prev) => prev.map((t, i) => (i === idx ? { ...t, ...patch } : t)));
  }

  function addCustomTable() {
    setTables((prev) => [...prev, { name: `Table ${prev.length + 1}`, capacity: 8, offThemeGroup: false }]);
  }

  function removeTable(idx: number) {
    setTables((prev) => prev.filter((_, i) => i !== idx));
  }

  async function handleCreate() {
    if (!getToken()) {
      router.push("/login?next=/rsvp/new");
      return;
    }
    if (!title.trim()) {
      toast.error("Please enter a title for your party or event.");
      setStep(1);
      return;
    }
    setSaving(true);
    try {
      const res = await createRsvpGathering({
        kind: "PARTY",
        title: title.trim(),
        description: description.trim(),
        posterUrl: posterUrl || null,
        venueName: venueName.trim(),
        city: city.trim(),
        latitude: pinValue.latitude,
        longitude: pinValue.longitude,
        mapsUrl: pinValue.mapsUrl,
        eventDate: eventDate || null,
        themeLabel: themeLabel.trim(),
        visibility,
        sector: sectorChoice || null,
        subCategory: subCategoryChoice || null,
        serviceSchedule: serviceSchedule || null,
        initialTables: tables.filter((t) => t.name.trim()),
        seatingMode,
        maxCapacity: maxCapacity.trim() ? Math.max(1, Number(maxCapacity) || 1) : null,
      });
      setCreated(res);
      setStep(3);
      toast.success("Party RSVP page created!");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not create RSVP page.");
    } finally {
      setSaving(false);
    }
  }

  async function handleSendInvites() {
    if (!created) return;
    const handles = parseHandlesInput(handlesRaw);
    if (handles.length === 0) {
      toast.error("Enter at least one @handle (e.g. @thabo, @lerato).");
      return;
    }
    setInviting(true);
    try {
      const res = await inviteRsvpFriends(created.gathering.id, handles);
      setInvitedList((prev) => Array.from(new Set([...prev, ...(res.invited || [])])));
      setHandlesRaw("");
      if (res.invited.length > 0) {
        toast.success(`Invited ${res.invited.map((h) => "@" + h).join(", ")} via DM & notification!`);
      }
      if (res.notFound.length > 0) {
        toast.message(`Not found on Azantix: ${res.notFound.map((h) => "@" + h).join(", ")}`);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not send invites.");
    } finally {
      setInviting(false);
    }
  }

  async function copyInvite() {
    if (!created) return;
    const url = buildInviteUrl(created.gathering.invitePath);
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Invite link copied — ready to paste in WhatsApp!");
    } catch {
      toast.message(url);
    }
  }

  const inviteUrl = created ? buildInviteUrl(created.gathering.invitePath) : "";

  return (
    <main className="mx-auto max-w-2xl space-y-6 px-4 py-6 pb-24">
      <div className="flex items-center justify-between">
        <Link href="/rsvp" className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-paper">
          <ArrowLeft className="size-4" aria-hidden="true" />
          My Parties &amp; Reservations
        </Link>
        <span className="rounded-full border border-gold/40 bg-gold/10 px-3 py-1 text-xs font-semibold text-[var(--gold-text)]">
          Step {step} of 3
        </span>
      </div>

      <div>
        <h1 className="font-display text-3xl text-paper">{isChurch ? "Church or Ministry RSVP" : "Host a Party / RSVP"}</h1>
        <p className="mt-1 text-sm text-muted">
          Set up your party, wedding or dinner in 60 seconds — no organiser approval needed.
        </p>
      </div>

      {/* Step progress pills */}
      <div className="grid grid-cols-3 gap-2">
        {[
          { n: 1 as const, label: "1. Poster & Theme" },
          { n: 2 as const, label: "2. Tables" },
          { n: 3 as const, label: "3. Invite Friends" },
        ].map((item) => (
          <div
            key={item.n}
            className={
              "rounded-xl border px-3 py-2 text-center text-xs font-semibold transition-colors " +
              (step === item.n
                ? "border-gold bg-gold text-ink"
                : step > item.n
                  ? "border-action/50 bg-action/15 text-paper"
                  : "border-line bg-card text-muted")
            }
          >
            {item.label}
          </div>
        ))}
      </div>

      {sectorChoice && sectorBySlug(sectorChoice) && step === 1 && (
        <section className="space-y-3 rounded-2xl border border-line bg-card p-4" data-testid="sector-subcategory-chips">
          <div>
            <span className="block text-xs font-semibold text-paper">{sectorBySlug(sectorChoice)!.label} · pick a sub-category (optional)</span>
            <div className="mt-1.5 flex flex-wrap gap-2" role="radiogroup" aria-label="Sub-category">
              {sectorBySlug(sectorChoice)!.subcategories.map((sc) => {
                const on = subCategoryChoice === sc.slug;
                return (
                  <button
                    key={sc.slug}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => setSubCategoryChoice(on ? "" : sc.slug)}
                    className={
                      "inline-flex min-h-9 items-center rounded-full border px-3.5 text-xs font-semibold transition-colors " +
                      (on ? "border-gold bg-gold text-ink" : "border-line bg-[var(--surface)] text-paper hover:border-gold")
                    }
                  >
                    {sc.label}
                  </button>
                );
              })}
            </div>
          </div>
          {isChurch && (
            <div>
              <span className="block text-xs font-semibold text-paper">Recurring service schedule (optional)</span>
              <div className="mt-1.5 flex flex-wrap gap-2" role="radiogroup" aria-label="Service schedule">
                {["Every Sunday", "Every Sunday · 09:00", "Every Wednesday", "Every Friday · Youth", "Monthly"].map((opt) => {
                  const on = serviceSchedule === opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => setServiceSchedule(on ? "" : opt)}
                      className={
                        "inline-flex min-h-9 items-center rounded-full border px-3.5 text-xs font-semibold transition-colors " +
                        (on ? "border-gold bg-gold text-ink" : "border-line bg-[var(--surface)] text-paper hover:border-gold")
                      }
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          {!isChurch && (
            <p className="text-xs text-muted">
              Selling tickets instead?{" "}
              <Link href="/organizer/events/new" className="font-semibold text-[var(--gold-text)] hover:underline">
                Create a ticketed event
              </Link>
            </p>
          )}
        </section>
      )}

      {step === 1 && (
        <section className="space-y-4 rounded-2xl border border-line bg-card p-5">
          <PhotoPicker
            label="Party poster or cover photo (optional)"
            hint="Guests see this poster when they open your invite."
            value={posterUrl}
            onChange={setPosterUrl}
            onBusyChange={setPhotoBusy}
            preview="wide"
          />

          <label className="block space-y-1">
            <span className="text-xs font-semibold text-paper">Party or event title *</span>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Lerato's 30th All-White Dinner"
              maxLength={120}
              className="w-full rounded-xl border border-line bg-[var(--surface)] px-3.5 py-2.5 text-sm text-paper placeholder:text-muted focus:border-gold focus:outline-none"
            />
          </label>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-paper">Date &amp; time</span>
              <input
                type="datetime-local"
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                className="w-full rounded-xl border border-line bg-[var(--surface)] px-3.5 py-2.5 text-sm text-paper focus:border-gold focus:outline-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-paper">Theme / Dress code (optional)</span>
              <input
                type="text"
                value={themeLabel}
                onChange={(e) => setThemeLabel(e.target.value)}
                placeholder="e.g. All White, Traditional Chic"
                maxLength={80}
                className="w-full rounded-xl border border-line bg-[var(--surface)] px-3.5 py-2.5 text-sm text-paper placeholder:text-muted focus:border-gold focus:outline-none"
              />
            </label>
          </div>

          <AzantixVenuePicker
            onPick={(v) => {
              setVenueName(v.name);
              if (v.city) setCity(v.city);
              setPinValue({ latitude: v.latitude, longitude: v.longitude, mapsUrl: v.mapsUrl });
            }}
          />

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-paper">Venue</span>
              <input
                type="text"
                value={venueName}
                onChange={(e) => setVenueName(e.target.value)}
                placeholder="e.g. Sandton Sky Lounge"
                maxLength={120}
                className="w-full rounded-xl border border-line bg-[var(--surface)] px-3.5 py-2.5 text-sm text-paper placeholder:text-muted focus:border-gold focus:outline-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-paper">City</span>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="e.g. Johannesburg"
                maxLength={80}
                className="w-full rounded-xl border border-line bg-[var(--surface)] px-3.5 py-2.5 text-sm text-paper placeholder:text-muted focus:border-gold focus:outline-none"
              />
            </label>
          </div>

          <LocationPinInput value={pinValue} onChange={setPinValue} venue={venueName} city={city} />

          <label className="block space-y-1">
            <span className="text-xs font-semibold text-paper">Short note for guests (optional)</span>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Parking, arrival time, or dress code tip…"
              className="w-full rounded-xl border border-line bg-[var(--surface)] px-3.5 py-2.5 text-sm text-paper placeholder:text-muted focus:border-gold focus:outline-none"
            />
          </label>

          <div className="space-y-1.5">
            <span className="block text-xs font-semibold text-paper">Who can view &amp; RSVP?</span>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: "INVITE_ONLY", title: "Invite-only", desc: "Only invited friends or link holders" },
                  { id: "PUBLIC", title: "Public RSVP", desc: "Anyone with the link can RSVP" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setVisibility(opt.id)}
                  className={
                    "rounded-xl border p-3 text-left transition-colors " +
                    (visibility === opt.id
                      ? "border-gold bg-gold/10 text-paper"
                      : "border-line bg-[var(--surface)] text-muted hover:border-gold/50")
                  }
                >
                  <span className="block text-sm font-semibold text-paper">{opt.title}</span>
                  <span className="block text-xs text-muted">{opt.desc}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="button"
              disabled={photoBusy}
              onClick={() => {
                if (!title.trim()) {
                  toast.error("Please enter a title first.");
                  return;
                }
                setStep(2);
              }}
              className="inline-flex min-h-11 items-center gap-2 rounded-full bg-action px-6 text-sm font-semibold text-action-fg disabled:opacity-60"
            >
              Next: Set up tables
              <ArrowRight className="size-4" aria-hidden="true" />
            </button>
          </div>
        </section>
      )}

      {step === 2 && (
        <section className="space-y-4 rounded-2xl border border-line bg-card p-5">
          <div>
            <h2 className="font-display text-2xl text-paper">Tables (optional)</h2>
            <p className="mt-1 text-sm text-muted">
              Guests can see which friends are seated at each table and request to join them. You can rename or add tables anytime.
            </p>
          </div>

          <div className="space-y-2">
            <span className="block text-xs font-semibold text-paper">How should seats be chosen?</span>
            <div className="grid gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setSeatingMode("PICK_YOUR_OWN")}
                className={
                  "rounded-xl border p-3 text-left transition-colors " +
                  (seatingMode === "PICK_YOUR_OWN"
                    ? "border-gold bg-gold/10 text-paper"
                    : "border-line bg-[var(--surface)] text-muted hover:border-gold/50")
                }
              >
                <span className="block text-sm font-semibold text-paper">Pick your own seat</span>
                <span className="block text-xs text-muted">Great for parties and lounges — guests claim a seat straight away.</span>
              </button>
              <button
                type="button"
                onClick={() => setSeatingMode("HOST_ASSIGNED")}
                className={
                  "rounded-xl border p-3 text-left transition-colors " +
                  (seatingMode === "HOST_ASSIGNED"
                    ? "border-gold bg-gold/10 text-paper"
                    : "border-line bg-[var(--surface)] text-muted hover:border-gold/50")
                }
              >
                <span className="block text-sm font-semibold text-paper">Host assigns seats</span>
                <span className="block text-xs text-muted">Great for weddings — guests request a table and you approve.</span>
              </button>
            </div>
          </div>

          <label className="block space-y-1">
            <span className="text-xs font-semibold text-paper">Event capacity (optional)</span>
            <input
              type="number"
              min={1}
              max={10000}
              value={maxCapacity}
              onChange={(e) => setMaxCapacity(e.target.value)}
              placeholder="Leave blank for no limit"
              className="w-full rounded-xl border border-line bg-[var(--surface)] px-3.5 py-2.5 text-sm text-paper placeholder:text-muted focus:border-gold focus:outline-none"
            />
            <span className="block text-xs text-muted">When the event is full, new Going RSVPs join the waitlist automatically.</span>
          </label>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => applyPreset(4, 8)}
              className="rounded-full border border-line bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold text-paper hover:border-gold"
            >
              4 tables × 8 seats
            </button>
            <button
              type="button"
              onClick={() => applyPreset(6, 8)}
              className="rounded-full border border-line bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold text-paper hover:border-gold"
            >
              6 tables × 8 seats
            </button>
            <button
              type="button"
              onClick={() => applyPreset(2, 6)}
              className="rounded-full border border-line bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold text-paper hover:border-gold"
            >
              2 tables × 6 seats
            </button>
            <button
              type="button"
              onClick={() => setTables([])}
              className="rounded-full border border-line bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold text-muted hover:text-paper"
            >
              Skip tables
            </button>
          </div>

          <div className="space-y-2.5">
            {tables.map((t, i) => (
              <div key={i} className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-[var(--surface)] p-2.5">
                <input
                  type="text"
                  value={t.name}
                  onChange={(e) => updateTable(i, { name: e.target.value })}
                  placeholder="Table name (e.g. Uni Friends)"
                  className="min-w-0 flex-1 rounded-lg border border-line bg-[var(--card-bg)] px-3 py-2 text-sm text-paper focus:border-gold focus:outline-none"
                />
                <label className="inline-flex items-center gap-1.5 text-xs text-muted">
                  Seats
                  <input
                    type="number"
                    min={1}
                    max={200}
                    value={t.capacity}
                    onChange={(e) => updateTable(i, { capacity: Math.max(1, Number(e.target.value) || 1) })}
                    className="w-16 rounded-lg border border-line bg-[var(--card-bg)] px-2 py-2 text-center text-sm text-paper focus:border-gold focus:outline-none"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => removeTable(i)}
                  aria-label={`Remove ${t.name}`}
                  className="inline-flex size-9 items-center justify-center rounded-lg border border-line text-muted hover:text-paper"
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={addCustomTable}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-line bg-[var(--surface)] px-4 text-xs font-semibold text-paper hover:border-gold"
          >
            <Plus className="size-3.5" aria-hidden="true" />
            Add table
          </button>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-3">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-line px-5 text-sm font-semibold text-paper hover:border-gold"
            >
              <ArrowLeft className="size-4" aria-hidden="true" />
              Back
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleCreate}
              className="inline-flex min-h-11 items-center gap-2 rounded-full bg-action px-6 text-sm font-semibold text-action-fg disabled:opacity-60"
            >
              <Sparkles className="size-4" aria-hidden="true" />
              {saving ? "Creating…" : "Create & Invite Friends"}
            </button>
          </div>
        </section>
      )}

      {step === 3 && created && (
        <section className="space-y-5 rounded-2xl border border-line bg-card p-5">
          <div className="flex items-start gap-3 rounded-xl border border-action/40 bg-action/10 p-3.5">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-action text-action-fg">
              <Check className="size-4" aria-hidden="true" />
            </span>
            <div>
              <p className="text-sm font-semibold text-paper">{created.gathering.title} is live!</p>
              <p className="text-xs text-muted">
                Send targeted invites to Azantix friends or share your private invite link on WhatsApp.
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <span className="block text-xs font-semibold text-paper">Invite Azantix friends by @handle</span>
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={handlesRaw}
                onChange={(e) => setHandlesRaw(e.target.value)}
                placeholder="@thabo, @lerato, @naledi"
                className="min-w-0 flex-1 rounded-xl border border-line bg-[var(--surface)] px-3.5 py-2.5 text-sm text-paper placeholder:text-muted focus:border-gold focus:outline-none"
              />
              <button
                type="button"
                disabled={inviting}
                onClick={handleSendInvites}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-action px-5 text-sm font-semibold text-action-fg disabled:opacity-60"
              >
                <Send className="size-4" aria-hidden="true" />
                {inviting ? "Sending…" : "Send invites"}
              </button>
            </div>
            {invitedList.length > 0 && (
              <p className="text-xs text-muted">
                Invited: {invitedList.map((h) => "@" + h).join(", ")}
              </p>
            )}
          </div>

          <div className="space-y-2 rounded-xl border border-line bg-[var(--surface)] p-4">
            <span className="block text-xs font-semibold text-paper">Share on WhatsApp or copy private link</span>
            <p className="truncate text-xs text-muted">{inviteUrl}</p>
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={copyInvite}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-gold bg-gold/10 px-4 text-xs font-semibold text-[var(--gold-text)]"
              >
                <Copy className="size-3.5" aria-hidden="true" />
                Copy WhatsApp / Invite Link
              </button>
              <a
                href={buildWhatsAppShareUrl(created.gathering.title, inviteUrl, created.gathering.themeLabel)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-action px-4 text-xs font-semibold text-action-fg"
              >
                Share on WhatsApp
              </a>
            </div>
          </div>

          <div className="flex justify-end">
            <Link
              href={`/rsvp/${encodeURIComponent(created.gathering.slug)}`}
              className="inline-flex min-h-11 items-center gap-2 rounded-full bg-action px-6 text-sm font-semibold text-action-fg"
            >
              <Users className="size-4" aria-hidden="true" />
              Open Guest &amp; Table Manager
            </Link>
          </div>
        </section>
      )}
    </main>
  );
}
