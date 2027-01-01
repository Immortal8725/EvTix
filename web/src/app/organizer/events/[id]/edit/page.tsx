"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api, getToken } from "@/lib/api";
import { Button, Field, Input, Select } from "@/components/ui";
import { PlacePin } from "@/components/place-pin";
import { LocationPinInput } from "@/components/location-pin-input";
import { AzantixVenuePicker } from "@/components/azantix-venue-picker";
import { ActionGrid, ActionLink } from "@/components/action-link";
import { Armchair, ArrowLeft, CalendarClock, ListChecks, Printer, ScanLine, Store, Users } from "lucide-react";
import { BannerUpload } from "@/components/banner-upload";
import { SeriesEditor } from "@/components/series-editor";
import { TicketButton } from "@/components/ticket-button";
import { TicketTypesEditor } from "@/components/ticket-types-editor";
import { fromApi, ticketProblems, toPayload, type TicketDraft } from "@/lib/tickets";
import { ExternalListingFields } from "@/components/external-listing-fields";
import { externalProblems } from "@/lib/create-steps";

type OrgEvent = {
  id: string;
  title: string;
  slug?: string;
  attendanceRegister?: boolean;
  selfCheckin?: boolean | null;
  selfCheckinAllowed?: boolean;
  status?: string;
  venueName?: string;
  venueAddress?: string;
  city?: string;
  lat?: number | null;
  lng?: number | null;
  mapsUrl?: string | null;
  bannerImageUrl?: string | null;
  ticketTypes?: Parameters<typeof fromApi>[0][];
  listingType?: string;
  externalTicketUrl?: string | null;
  externalTicketLabel?: string | null;
  externalSourceNote?: string | null;
};

export default function EditPlace() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [status, setStatus] = useState("");
  const [venueName, setVenueName] = useState("");
  const [venueAddress, setVenueAddress] = useState("");
  const [city, setCity] = useState("");
  const [pin, setPin] = useState<{ lat: number; lng: number } | null>(null);
  const [mapsUrl, setMapsUrl] = useState<string | null>(null);
  const [pinCleared, setPinCleared] = useState(false);
  const [missing, setMissing] = useState("");
  const [banner, setBanner] = useState("");
  const [tickets, setTickets] = useState<TicketDraft[]>([]);
  const [register, setRegister] = useState(false);
  const [selfCheckin, setSelfCheckin] = useState<"default" | "on" | "off">("default");
  const [external, setExternal] = useState(false);
  const [savedExternal, setSavedExternal] = useState(false);
  const [dropIn, setDropIn] = useState(false);
  const [extUrl, setExtUrl] = useState("");
  const [extLabel, setExtLabel] = useState("");
  const [extNote, setExtNote] = useState("");
  const [soldAny, setSoldAny] = useState(false);

  useEffect(() => {
    if (!getToken()) {
      setMissing("login");
      return;
    }
    api<{ events: OrgEvent[] }>("/api/v1/organizer/events")
      .then((r) => {
        const event = (r.events || []).find((item) => item.id === params.id);
        if (!event) {
          setMissing("This event is not on your organiser list.");
          return;
        }
        setTitle(event.title);
        setSlug(event.slug || "");
        setStatus(event.status || "");
        setVenueName(event.venueName || "");
        setVenueAddress(event.venueAddress || "");
        setCity(event.city || "");
        setBanner(event.bannerImageUrl || "");
        setTickets((event.ticketTypes || []).map(fromApi));
        setRegister(!!event.attendanceRegister);
        setSelfCheckin(event.selfCheckin == null ? "default" : event.selfCheckin ? "on" : "off");
        setExternal(event.listingType === "external");
        setSavedExternal(event.listingType === "external");
        setDropIn(event.listingType === "drop_in");
        setExtUrl(event.externalTicketUrl || "");
        setExtLabel(event.externalTicketLabel || "");
        setExtNote(event.externalSourceNote || "");
        setSoldAny((event.ticketTypes || []).some((t) => Number((t as { quantitySold?: number }).quantitySold || 0) > 0));

        if (event.lat != null && event.lng != null) {
          setPin({ lat: Number(event.lat), lng: Number(event.lng) });
        }
        if (event.mapsUrl) setMapsUrl(event.mapsUrl);
      })
      .catch((e) => setMissing(e.message));
  }, [params.id]);

  async function save() {
    try {
      await api(`/api/v1/events/${params.id}`, {
        method: "PUT",
        body: JSON.stringify({
          venueName,
          venueAddress,
          city,
          ...(pin ? { lat: pin.lat, lng: pin.lng } : pinCleared ? { clearLocation: true } : {}),
          ...(mapsUrl ? { mapsUrl } : {}),
        }),
      });
      toast.success("Place saved");
      router.push("/organizer");
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  async function saveRegister() {
    try {
      await api(`/api/v1/events/${params.id}`, {
        method: "PUT",
        body: JSON.stringify({
          attendanceRegister: register,
          selfCheckin: selfCheckin === "default" ? null : selfCheckin === "on",
        }),
      });
      toast.success("Attendance settings saved");
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  async function saveBannerLink() {
    try {
      await api(`/api/v1/events/${params.id}`, { method: "PUT", body: JSON.stringify({ bannerImageUrl: banner.trim() ? banner.trim() : null }) });
      toast.success("Banner saved");
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  async function saveListing() {
    const problems = external ? externalProblems(extUrl, extLabel) : [];
    if (problems.length) {
      toast.error(problems[0]);
      return;
    }
    try {
      await api(`/api/v1/events/${params.id}`, {
        method: "PUT",
        body: JSON.stringify(
          external
            ? { listingType: "external", externalTicketUrl: extUrl.trim(), externalTicketLabel: extLabel.trim(), externalSourceNote: extNote.trim() }
            : { listingType: "azantix" },
        ),
      });
      setSavedExternal(external);
      toast.success(external ? "Listing saved. The page links to the official seller." : "Tickets are sold on Azantix again. Add ticket types below.");
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  async function saveTickets() {
    const problems = ticketProblems(tickets);
    if (problems.length) {
      toast.error(problems[0]);
      return;
    }
    try {
      await api(`/api/v1/events/${params.id}`, { method: "PUT", body: JSON.stringify({ ticketTypes: toPayload(tickets) }) });
      // Reload so new tickets get their ids (a second save then updates instead of duplicating).
      const r = await api<{ events: OrgEvent[] }>("/api/v1/organizer/events");
      const fresh = (r.events || []).find((item) => item.id === params.id);
      if (fresh) setTickets((fresh.ticketTypes || []).map(fromApi));
      toast.success("Tickets saved");
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  if (missing === "login") return <Link href="/login" className="text-gold">Sign in</Link>;
  if (missing) return <p>{missing}</p>;
  if (!title) return <p>Loading the place…</p>;

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <p className="text-xs uppercase tracking-[0.2em] text-gold">One pin</p>
      <h1 className="font-display text-4xl">Pin {title}</h1>
      <nav aria-label="Event sections">
        <ActionGrid>
          {!dropIn && <><ActionLink href={`/organizer/events/${params.id}/live`} primary icon={<ScanLine size={18} />}>Live gate (add scanners)</ActionLink>
          <ActionLink href={`/organizer/events/${params.id}/house`} icon={<Store size={18} />}>Shop, queue, seats</ActionLink>
          <ActionLink href={`/organizer/events/${params.id}/questions`} icon={<ListChecks size={18} />}>Checkout questions and attendee list</ActionLink>
          <ActionLink href={`/organizer/events/${params.id}/house#seats`} icon={<Armchair size={18} />}>Reserved seating planner</ActionLink>
          <ActionLink href={`/organizer/events/${params.id}/box-office`} icon={<Printer size={18} />}>Box office and printing</ActionLink>
          <ActionLink href={`/organizer/crew?event=${params.id}`} icon={<Users size={18} />}>Crew</ActionLink></>}
          <ActionLink href={`/organizer/events/${params.id}/change`} icon={<CalendarClock size={18} />}>Move or cancel</ActionLink>
          <ActionLink href="/organizer" icon={<ArrowLeft size={18} />}>Organiser dashboard</ActionLink>
        </ActionGrid>
      </nav>
      <div id="place" className="card scroll-mt-24 space-y-4 p-5">
        <AzantixVenuePicker
          onPick={(v) => {
            setVenueName(v.name);
            if (v.city) setCity(v.city);
            setPin(v.latitude != null && v.longitude != null ? { lat: v.latitude, lng: v.longitude } : null);
            setMapsUrl(v.mapsUrl);
            setPinCleared(v.latitude == null && v.longitude == null && !v.mapsUrl);
          }}
        />
        <Field label="Place">
          <Input value={venueName} onChange={(e) => setVenueName(e.target.value)} />
        </Field>
        <Field label="City">
          <Input value={city} onChange={(e) => setCity(e.target.value)} />
        </Field>
        <PlacePin city={city} address={venueAddress} onAddress={setVenueAddress} pin={pin} onPin={setPin} />
        <LocationPinInput
          value={{ latitude: pin?.lat ?? null, longitude: pin?.lng ?? null, mapsUrl }}
          onChange={(next) => {
            setPin(next.latitude != null && next.longitude != null ? { lat: next.latitude, lng: next.longitude } : null);
            setMapsUrl(next.mapsUrl);
            setPinCleared(next.latitude == null && next.longitude == null && !next.mapsUrl);
          }}
          venue={venueName}
          city={city}
        />
        <Button onClick={save}>Save place</Button>
      </div>
      <div className="card space-y-4 p-5">
        <div>
          <h2 className="font-display text-2xl">Poster</h2>
          <p className="text-sm text-muted">Change it whenever you like, even after publishing. For a series it shows on every session. Shared links pick up the new poster.</p>
        </div>
        <BannerUpload value={banner} onChange={setBanner} eventId={params.id} />
        <Button variant="ghost" onClick={saveBannerLink}>Save poster link</Button>
      </div>
      {!dropIn && <div className="card space-y-4 p-5">
        <h2 className="font-display text-2xl">Ticket seller</h2>
        <ExternalListingFields
          external={external}
          onExternal={setExternal}
          url={extUrl}
          onUrl={setExtUrl}
          label={extLabel}
          onLabel={setExtLabel}
          note={extNote}
          onNote={setExtNote}
          locked={soldAny && !savedExternal}
        />
        <Button onClick={saveListing}>Save ticket seller</Button>
      </div>}
      {!dropIn && !savedExternal && (
      <div className="card space-y-4 p-5">
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-1" checked={register} onChange={(e) => setRegister(e.target.checked)} />
          <span>
            <span className="font-medium">Keep an attendance register</span>
            <span className="block text-neutral-500">For free or paid events. Holding a ticket is the RSVP.</span>
          </span>
        </label>
        <Field label="Self check-in (screen code and NFC sticker)">
          <Select value={selfCheckin} onChange={(e) => setSelfCheckin(e.target.value as "default" | "on" | "off")}>
            <option value="default">Default: on for free events, off for paid events</option>
            <option value="on">On</option>
            <option value="off">Off, scan tickets at the door only</option>
          </Select>
        </Field>
        <p className="text-xs text-neutral-500">
          Self check-in only marks the register. It never uses up a ticket, so ticket holders are still scanned in at the
          door.
        </p>
        <Button onClick={saveRegister}>Save attendance settings</Button>
      </div>
      )}
      <div className="card space-y-4 p-5">
        <SeriesEditor eventId={params.id} dropIn={dropIn} published={status === "published"} />
      </div>
      {!dropIn && !savedExternal && (
        <div className="card space-y-4 p-5">
          <TicketTypesEditor tickets={tickets} onChange={setTickets} />
          <Button onClick={saveTickets}>Save tickets</Button>
        </div>
      )}
      {slug && status === "published" && !dropIn && !savedExternal && <TicketButton slug={slug} title={title} />}
    </div>
  );
}
