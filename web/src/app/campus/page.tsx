"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { api, getToken } from "@/lib/api";
import { Button } from "@/components/ui";

const ACTIVITIES = ["soccer", "drama", "singing", "dance", "debate", "choir"];

export default function CampusPage() {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [city, setCity] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [whatsapp, setWhatsapp] = useState(false);
  const [cityNotices, setCityNotices] = useState(false);
  const [notices, setNotices] = useState<string[]>([]);
  const [sent, setSent] = useState(false);
  const [authed, setAuthed] = useState(false);
  const [verifiedCampus, setVerifiedCampus] = useState("");

  useEffect(() => {
    setAuthed(!!getToken());
  }, []);

  useEffect(() => {
    if (!authed) return;
    api<{ campus?: string; campusVerified?: boolean; city?: string; affiliations?: string; whatsappOptIn?: boolean; cityNotices?: boolean }>("/api/v1/users/me")
      .then((me) => {
        setVerifiedCampus(me.campusVerified ? me.campus?.trim() || "" : "");
        setCity(me.city || "");
        setPicked((me.affiliations || "").split(",").map((a) => a.trim()).filter(Boolean));
        setWhatsapp(!!me.whatsappOptIn);
        setCityNotices(!!me.cityNotices);
      })
      .catch(() => undefined);
    api<{ notifications: { template?: string; body?: string }[] }>("/api/v1/notifications/my")
      .then((r) =>
        setNotices(
          (r.notifications || [])
            .filter((n) => (n.template || "").startsWith("city_notice"))
            .map((n) => n.body || "")
            .filter(Boolean),
        ),
      )
      .catch(() => undefined);
  }, [authed]);

  if (!authed) {
    return (
      <div className="day mx-auto max-w-lg space-y-4 p-6">
        <h1 className="font-display text-5xl">Campus</h1>
        <p>
          <Link href="/login?next=/campus" className="font-semibold text-ink underline">
            Sign in
          </Link>{" "}
          then confirm a university email. A typed address is not enough.
        </p>
      </div>
    );
  }

  function toggle(activity: string) {
    setPicked((cur) => (cur.includes(activity) ? cur.filter((a) => a !== activity) : [...cur, activity]));
  }

  return (
    <div className="day mx-auto max-w-lg space-y-6 p-6">
      <p className="text-xs uppercase tracking-[0.2em] text-ink/70">University</p>
      <h1 className="font-display text-5xl">Campus</h1>
      {verifiedCampus && (
        <nav aria-label="Your campus" className="flex flex-wrap gap-4">
          <Link href={`/campus/hub/${encodeURIComponent(verifiedCampus.toLowerCase())}`} className="font-semibold text-ink underline">
            {verifiedCampus} events →
          </Link>
          <Link href="/campus/societies" className="font-semibold text-ink underline">Student societies →</Link>
        </nav>
      )}
      <p>
        You stay an Explorer. Campus events open after a code is sent to a real university email. The code expires, and it
        is not stored in the log. If the message is quarantined, resend it.
      </p>

      <form
        className="card space-y-3 p-5"
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            const r = await api<{ message: string; sent: boolean }>(`/api/v1/users/campus`, {
              method: "POST",
              body: JSON.stringify({ email }),
            });
            setSent(r.sent);
            if (r.sent) toast.success(r.message);
            else toast.error(r.message);
          } catch (err) {
            toast.error((err as Error).message);
          }
        }}
      >
        <label className="block text-sm font-medium">
          University email
          <input
            className="mt-1 w-full rounded-xl border px-3 py-2"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@university.ac.za"
            autoComplete="email"
          />
        </label>
        <Button>Send code</Button>
      </form>

      {sent && (
        <form
          className="card space-y-3 p-5"
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              const r = await api<{ campus: string }>(`/api/v1/users/campus/verify`, {
                method: "POST",
                body: JSON.stringify({ code }),
              });
              setVerifiedCampus(r.campus.trim());
              setCode("");
              setSent(false);
              toast.success(`Verified for ${r.campus}`);
            } catch (err) {
              toast.error((err as Error).message);
            }
          }}
        >
          <label className="block text-sm font-medium">
            Code from your inbox
            <input
              className="mt-1 w-full rounded-xl border px-3 py-2"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              inputMode="numeric"
              autoComplete="one-time-code"
            />
          </label>
          <div className="flex flex-wrap gap-3">
            <Button>Confirm code</Button>
            <Button
              type="button"
              variant="paper"
              onClick={async () => {
                try {
                  const r = await api<{ message: string }>(`/api/v1/users/campus/resend`, { method: "POST" });
                  toast.success(r.message);
                } catch (err) {
                  toast.error((err as Error).message);
                }
              }}
            >
              Resend if quarantined
            </Button>
          </div>
        </form>
      )}

      <form
        className="card space-y-3 p-5"
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            await api(`/api/v1/users/profile`, {
              method: "PUT",
              body: JSON.stringify({
                city,
                affiliations: picked.join(","),
                whatsappOptIn: whatsapp,
                cityNotices,
              }),
            });
            toast.success("City and activities saved");
          } catch (err) {
            toast.error((err as Error).message);
          }
        }}
      >
        <label className="block text-sm font-medium">
          City
          <input className="mt-1 w-full rounded-xl border px-3 py-2" value={city} onChange={(e) => setCity(e.target.value)} />
        </label>
        <p className="text-sm font-medium">Activities you are part of</p>
        <div className="flex flex-wrap gap-2">
          {ACTIVITIES.map((activity) => (
            <button
              key={activity}
              type="button"
              className={`rounded-full px-3 py-1.5 text-sm ${picked.includes(activity) ? "bg-gold text-ink" : "border border-ink/20"}`}
              onClick={() => toggle(activity)}
            >
              {activity}
            </button>
          ))}
        </div>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" checked={cityNotices} onChange={(e) => setCityNotices(e.target.checked)} />
          <span>Tell me when an event is published or updated in this city. Off until you tick this. It uses the city you typed, not your location.</span>
        </label>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" checked={whatsapp} onChange={(e) => setWhatsapp(e.target.checked)} />
          <span>WhatsApp me a digest, a booking confirmation, or one notice about that event. Do not send every nearby event.</span>
        </label>
        <Button>Save</Button>
      </form>

      {notices.length > 0 && (
        <div className="card space-y-2 p-5">
          <h2 className="font-display text-2xl">City notices</h2>
          {notices.map((notice) => (
            <p key={notice} className="text-sm">{notice}</p>
          ))}
        </div>
      )}

      <div className="flex flex-wrap gap-4 text-sm font-semibold">
        <Link href="/campus/nearby" className="underline">
          Nearby map
        </Link>
        <button
          className="underline"
          onClick={async () => {
            try {
              const r = await api<{ sent: boolean; message?: string; count?: number }>(`/api/v1/campus/digest`, {
                method: "POST",
              });
              toast.success(r.sent ? `Digest sent (${r.count})` : r.message || "Nothing to send");
            } catch (err) {
              toast.error((err as Error).message);
            }
          }}
        >
          Send one digest
        </button>
      </div>
    </div>
  );
}
