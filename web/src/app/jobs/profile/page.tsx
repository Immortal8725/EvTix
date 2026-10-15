"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { CrewSummary } from "@/components/crew-card";
import { Badge, Button, Field, Input, Select, Textarea } from "@/components/ui";
import { api, when, zar } from "@/lib/api";
import { CREW_AREAS, CREW_ROLES, PORTFOLIO_SKILLS, crewLabel, type CrewCard, type HireRequest } from "@/lib/crew";

/** Crew portal: my profile, portfolio and hire requests. The API requires the crew role (granted by a super admin). */
export default function CrewProfilePage() {
  const [me, setMe] = useState<CrewCard | null>(null);
  const [err, setErr] = useState("");
  const [requests, setRequests] = useState<HireRequest[]>([]);
  const [f, setF] = useState({
    kind: "individual",
    companyName: "",
    teamSize: "",
    headline: "",
    roles: [] as string[],
    area: "",
    travelKm: "40",
    psiraNumber: "",
    yearsExperience: "",
    bio: "",
    dayRate: "",
  });
  const [item, setItem] = useState({ kind: "photo", url: "", caption: "" });

  const load = useCallback(async () => {
    try {
      const d = await api<CrewCard>("/api/v1/crew/me/profile");
      setMe(d);
      setF({
        kind: d.kind,
        companyName: d.companyName ?? "",
        teamSize: d.teamSize ? String(d.teamSize) : "",
        headline: d.headline ?? "",
        roles: d.roles,
        area: d.area ?? "",
        travelKm: String(d.travelKm ?? 40),
        psiraNumber: d.psiraNumber ?? "",
        yearsExperience: d.yearsExperience != null ? String(d.yearsExperience) : "",
        bio: d.bio ?? "",
        dayRate: d.dayRate != null ? String(d.dayRate) : "",
      });
      setRequests((await api<{ requests: HireRequest[] }>("/api/v1/crew/requests")).requests);
    } catch (e) {
      setErr((e as Error).message);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const area = CREW_AREAS.find((a) => a.name === f.area);
    try {
      setMe(
        await api<CrewCard>("/api/v1/crew/me/profile", {
          method: "PUT",
          body: JSON.stringify({ ...f, ...(area ? { lat: area.lat, lng: area.lng, city: area.city } : {}) }),
        }),
      );
      toast.success("Profile saved");
    } catch (err) {
      toast.error((err as Error).message);
    }
  }

  async function decide(r: HireRequest, decision: "accept" | "decline") {
    try {
      await api(`/api/v1/crew/requests/${r.id}/${decision}`, { method: "POST", body: "{}" });
      toast.success(decision === "accept" ? "Accepted. It's on your shifts now." : "Declined");
      load();
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  if (err) {
    return (
      <div className="card space-y-3 p-6">
        <p className="font-display text-2xl">Crew profile</p>
        <p className="text-paper/70">{err}</p>
        <p className="text-sm text-paper/60">
          Join the crew list first, then a super admin approves your crew role. <Link href="/jobs/register" className="text-gold hover:underline">Join the crew list</Link>
        </p>
      </div>
    );
  }
  if (!me) return <p className="text-paper/60">Loading…</p>;

  const pending = requests.filter((r) => r.status === "pending");
  const wantsPortfolio = f.roles.some((r) => PORTFOLIO_SKILLS.has(r));

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="font-display text-4xl">My crew profile</h1>
        <Link href="/jobs" className="text-sm text-gold hover:underline">
          Open calls →
        </Link>
      </div>

      <section className="space-y-3">
        <h2 className="font-display text-2xl">
          Hire requests {pending.length > 0 && <Badge tone="gold">{pending.length} new</Badge>}
        </h2>
        {!requests.length && <p className="text-paper/60">No requests yet. Organisers find you by skill and distance.</p>}
        {requests.map((r) => (
          <div key={r.id} className="card flex flex-wrap items-center justify-between gap-3 p-4">
            <div>
              <p className="font-semibold">
                {r.organiser} · {crewLabel(r.role)} · {crewLabel(r.shift)} · {zar(r.rate)}
              </p>
              <p className="text-sm text-paper/60">
                {r.eventTitle} · {when(r.eventStart)}
                {r.venue ? ` · ${r.venue}` : ""}
                {r.distanceKm != null ? ` · ~${r.distanceKm} km from you` : ""}
              </p>
              {r.message && <p className="mt-1 text-sm">“{r.message}”</p>}
              {r.contactPhone && (
                <p className="mt-1 text-sm">
                  Organiser&apos;s number:{" "}
                  <a className="font-semibold text-gold hover:underline" href={`tel:${r.contactPhone}`}>
                    {r.contactPhone}
                  </a>
                </p>
              )}
            </div>
            {r.status === "pending" ? (
              <div className="flex gap-2">
                <Button onClick={() => decide(r, "accept")}>Accept</Button>
                <Button variant="ghost" onClick={() => decide(r, "decline")}>
                  Decline
                </Button>
              </div>
            ) : (
              <Badge tone={r.status === "accepted" ? "moss" : "mute"}>{r.status}</Badge>
            )}
          </div>
        ))}
      </section>

      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <form onSubmit={save} className="card grid gap-3 p-5 md:grid-cols-2">
          <h2 className="font-display text-2xl md:col-span-2">Profile</h2>
          <Field label="I work as">
            <Select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}>
              <option value="individual">An individual</option>
              <option value="company">A company or team</option>
            </Select>
          </Field>
          {f.kind === "company" ? (
            <Field label="Company name">
              <Input value={f.companyName} onChange={(e) => setF({ ...f, companyName: e.target.value })} />
            </Field>
          ) : (
            <Field label="Years of experience">
              <Input inputMode="numeric" value={f.yearsExperience} onChange={(e) => setF({ ...f, yearsExperience: e.target.value })} />
            </Field>
          )}
          {f.kind === "company" && (
            <Field label="Team size">
              <Input inputMode="numeric" value={f.teamSize} onChange={(e) => setF({ ...f, teamSize: e.target.value })} />
            </Field>
          )}
          <Field label="Headline">
            <Input maxLength={140} value={f.headline} onChange={(e) => setF({ ...f, headline: e.target.value })} placeholder="What you do, in one line" />
          </Field>
          <div className="md:col-span-2">
            <p className="mb-1.5 text-xs font-semibold uppercase tracking-[0.12em] text-paper/60">Skills</p>
            <div className="flex flex-wrap gap-2">
              {CREW_ROLES.map((r) => {
                const on = f.roles.includes(r.id);
                return (
                  <button
                    type="button"
                    key={r.id}
                    onClick={() => setF({ ...f, roles: on ? f.roles.filter((x) => x !== r.id) : [...f.roles, r.id] })}
                    className={`rounded-full px-3 py-1 text-sm ${on ? "bg-gold text-ink" : "border border-line"}`}
                  >
                    {r.label}
                  </button>
                );
              })}
            </div>
          </div>
          {f.roles.includes("security") && (
            <Field label="PSIRA registration number (required for security)">
              <Input inputMode="numeric" value={f.psiraNumber} onChange={(e) => setF({ ...f, psiraNumber: e.target.value })} />
            </Field>
          )}
          <Field label="Base area (organisers only see this name)">
            <Select value={f.area} onChange={(e) => setF({ ...f, area: e.target.value })}>
              <option value="">Choose your area</option>
              {CREW_AREAS.map((a) => (
                <option key={a.name} value={a.name}>
                  {a.name}, {a.city}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="I'll travel up to">
            <Select value={f.travelKm} onChange={(e) => setF({ ...f, travelKm: e.target.value })}>
              {["10", "25", "40", "60", "80", "100", "150", "200", "500"].map((k) => (
                <option key={k} value={k}>
                  {k} km
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Day rate (R)">
            <Input inputMode="decimal" value={f.dayRate} onChange={(e) => setF({ ...f, dayRate: e.target.value })} />
          </Field>
          <div className="md:col-span-2">
            <Field label="About">
              <Textarea rows={3} value={f.bio} onChange={(e) => setF({ ...f, bio: e.target.value })} />
            </Field>
          </div>
          <div className="md:col-span-2">
            <Button type="submit">Save profile</Button>
          </div>
        </form>

        <aside className="space-y-4">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-paper/60">How organisers see you</p>
          <CrewSummary c={me} />
          <div className="card space-y-3 p-4">
            <h2 className="font-display text-xl">Portfolio</h2>
            <p className="text-sm text-paper/60">
              {wantsPortfolio ? "Photographers, video, camera and DJ crew get hired faster with examples." : "Optional: add photos or links to past work."} Up to 12
              items, https links only.
            </p>
            {me.portfolio.map((p) => (
              <div key={p.id} className="flex items-center justify-between gap-2 text-sm">
                <a href={p.url} target="_blank" rel="noopener noreferrer nofollow" className="truncate text-gold hover:underline">
                  {p.caption || p.url}
                </a>
                <Button
                  variant="ghost"
                  className="px-3 py-1"
                  onClick={async () => {
                    try {
                      setMe(await api<CrewCard>(`/api/v1/crew/me/portfolio/${p.id}`, { method: "DELETE" }));
                    } catch (e) {
                      toast.error((e as Error).message);
                    }
                  }}
                >
                  Remove
                </Button>
              </div>
            ))}
            <form
              className="space-y-2"
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  setMe(await api<CrewCard>("/api/v1/crew/me/portfolio", { method: "POST", body: JSON.stringify(item) }));
                  setItem({ kind: item.kind, url: "", caption: "" });
                } catch (err) {
                  toast.error((err as Error).message);
                }
              }}
            >
              <Select value={item.kind} onChange={(e) => setItem({ ...item, kind: e.target.value })}>
                <option value="photo">Photo</option>
                <option value="video">Video</option>
                <option value="mix">Mix or set</option>
                <option value="link">Other link</option>
              </Select>
              <Input required placeholder="https://" value={item.url} onChange={(e) => setItem({ ...item, url: e.target.value })} />
              <Input placeholder="Caption" value={item.caption} onChange={(e) => setItem({ ...item, caption: e.target.value })} />
              <Button type="submit" variant="ghost">
                Add to portfolio
              </Button>
            </form>
          </div>
        </aside>
      </div>
    </div>
  );
}
