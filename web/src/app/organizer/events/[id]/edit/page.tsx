"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api, getToken } from "@/lib/api";
import { Button, Field, Input } from "@/components/ui";
import { PlacePin } from "@/components/place-pin";
import { BannerUpload } from "@/components/banner-upload";
import { SeriesEditor } from "@/components/series-editor";
import { TicketButton } from "@/components/ticket-button";
import { TicketTypesEditor } from "@/components/ticket-types-editor";
import { fromApi, ticketProblems, toPayload, type TicketDraft } from "@/lib/tickets";

type OrgEvent = {
  id: string;
  title: string;
  slug?: string;
  status?: string;
  venueName?: string;
  venueAddress?: string;
  city?: string;
  lat?: number | null;
  lng?: number | null;
  bannerImageUrl?: string | null;
  ticketTypes?: Parameters<typeof fromApi>[0][];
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
  const [missing, setMissing] = useState("");
  const [banner, setBanner] = useState("");
  const [tickets, setTickets] = useState<TicketDraft[]>([]);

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
        if (event.lat != null && event.lng != null) {
          setPin({ lat: Number(event.lat), lng: Number(event.lng) });
        }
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
          ...(pin ? { lat: pin.lat, lng: pin.lng } : {}),
        }),
      });
      toast.success("Place saved");
      router.push("/organizer");
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  async function saveBannerLink() {
    try {
      await api(`/api/v1/events/${params.id}`, { method: "PUT", body: JSON.stringify({ bannerImageUrl: banner }) });
      toast.success("Banner saved");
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
      <div className="card space-y-4 p-5">
        <Field label="Place">
          <Input value={venueName} onChange={(e) => setVenueName(e.target.value)} />
        </Field>
        <Field label="City">
          <Input value={city} onChange={(e) => setCity(e.target.value)} />
        </Field>
        <PlacePin city={city} address={venueAddress} onAddress={setVenueAddress} pin={pin} onPin={setPin} />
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
      <div className="card space-y-4 p-5">
        <SeriesEditor eventId={params.id} />
      </div>
      <div className="card space-y-4 p-5">
        <TicketTypesEditor tickets={tickets} onChange={setTickets} />
        <Button onClick={saveTickets}>Save tickets</Button>
      </div>
      {slug && status === "published" && <TicketButton slug={slug} title={title} />}
    </div>
  );
}
