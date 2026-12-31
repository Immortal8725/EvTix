"use client";

import { InfiniteSentinel } from "@/components/infinite-sentinel";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getToken, getUser, money, when as whenLabel } from "@/lib/api";
import { Banner } from "@/components/banner";
import { Badge } from "@/components/ui";
import { CATS } from "@/lib/browse";
import { cardPriceText } from "@/lib/listing";
import {
  activeCount,
  apiQuery,
  EMPTY,
  type Filters,
  filtersToQuery,
  PRICE_MAX,
  PRICE_STEP,
  priceLabel,
  resultLabel,
  setPrice,
  setWhen,
  toggle,
} from "@/lib/explore";

export type ExploreEvent = {
  id: string;
  slug: string;
  title: string;
  startDateTime: string;
  venueName?: string;
  city?: string;
  category?: string;
  campus?: string;
  bannerImageUrl?: string;
  currency?: string;
  soldOut?: boolean;
  fromPrice?: number | null;
  listingType?: string | null;
  studentFriendly?: boolean;
  distanceKm?: number;
};

type Page = { events: ExploreEvent[]; total: number; hasMore: boolean };

const on = "bg-action text-action-fg border-gold";

function Chip({ active, onClick, children, label }: { active: boolean; onClick: () => void; children: React.ReactNode; label?: string }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active} aria-label={label} className={`chip ${active ? on : ""}`}>
      {children}
    </button>
  );
}

export function ExploreBrowse({ initialFilters, initial, cities }: { initialFilters: Filters; initial: Page | null; cities: string[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const [f, setF] = useState<Filters>(initialFilters);
  const [data, setData] = useState<Page | null>(initial);
  const [extra, setExtra] = useState<ExploreEvent[]>([]);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(!initial);
  const [error, setError] = useState("");
  const [panel, setPanel] = useState<"" | "price" | "dates" | "campus" | "more">("");
  const first = useRef(!!initial);
  const user = typeof window === "undefined" ? null : (getUser() as (ReturnType<typeof getUser> & { campus?: string; campusVerified?: boolean; city?: string }) | null);
  const myCampus = user?.campusVerified && user.campus ? user.campus : "";

  // Keep the URL in step so the list can be shared.
  useEffect(() => {
    const q = filtersToQuery(f);
    router.replace(q ? `${pathname}?view=filters&${q}` : `${pathname}?view=filters`, { scroll: false });
  }, [f, pathname, router]);

  const sequence = useRef(0);
  const inFlight = useRef(false);
  const [settledFilters, setSettledFilters] = useState<Filters | null>(initial ? initialFilters : null);
  const [failedPage, setFailedPage] = useState<number | null>(null);
  const pendingFilters = settledFilters !== f;

  const load = useCallback(
    async (p: number) => {
      if (p > 0 && inFlight.current) return;
      const seq = ++sequence.current;
      inFlight.current = true;
      const filters = f;
      const { query } = apiQuery(filters, { page: p });
      setLoading(true);
      setError("");
      setFailedPage(null);
      try {
        const token = f.campus === "mine" ? getToken() : null;
        const res = await fetch("/api/v1/events/browse?" + query, { headers: token ? { Authorization: "Bearer " + token } : {} });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error((body as { error?: string }).error || "Could not load events");
        const next = body as Page;
        if (!Array.isArray(next.events)) throw new Error("Could not load events");
        if (seq !== sequence.current) return;
        if (p === 0) {
          setData(next);
          setExtra([]);
        } else {
          setExtra((x) => [...x, ...next.events]);
          setData((d) => (d ? { ...d, hasMore: next.hasMore && next.events.length > 0 } : next));
        }
        setPage(p);
      } catch (e) {
        if (seq !== sequence.current) return;
        setFailedPage(p);
        setError(e instanceof Error ? e.message : "Could not load events");
      } finally {
        if (seq === sequence.current) {
          inFlight.current = false;
          setLoading(false);
          setSettledFilters(f);
        }
      }
    },
    [f],
  );

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    // Ignore any response for the previous filters, including during the debounce.
    sequence.current++;
    inFlight.current = true;
    const t = setTimeout(() => load(0), 250);
    const requests = sequence;
    const busy = inFlight;
    return () => {
      clearTimeout(t);
      requests.current++;
      busy.current = false;
    };
  }, [load]);

  const count = activeCount(f);
  const events = useMemo(() => {
    const seen = new Set<string>();
    return [...(data?.events || []), ...extra].filter((e) => {
      if (seen.has(e.id)) return false;
      seen.add(e.id);
      return true;
    });
  }, [data, extra]);
  const total = data?.total ?? 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2" role="group" aria-label="When">
        <Chip active={f.when === "tonight"} onClick={() => setF((x) => setWhen(x, "tonight"))}>Tonight</Chip>
        <Chip active={f.when === "weekend"} onClick={() => setF((x) => setWhen(x, "weekend"))}>This weekend</Chip>
        <Chip active={f.when === "dates"} onClick={() => { setF((x) => (x.when === "dates" ? x : setWhen(x, "dates"))); setPanel((p) => (p === "dates" ? "" : "dates")); }}>
          {f.when === "dates" && (f.from || f.to) ? `${f.from || "…"} → ${f.to || "…"}` : "Pick dates"}
        </Chip>
        <span aria-hidden="true" className="self-center text-muted">|</span>
        <Chip active={f.free} onClick={() => setF((x) => toggle(x, "free"))}>Free (RSVP)</Chip>
        <Chip active={f.students} onClick={() => setF((x) => toggle(x, "students"))}>Students only</Chip>
        <Chip active={!!f.campus} onClick={() => setPanel((p) => (p === "campus" ? "" : "campus"))}>
          {f.campus === "mine" ? `My campus${myCampus ? ` · ${myCampus}` : ""}` : f.campus || "My campus"}
        </Chip>
        <Link className="chip" href="/campus/nearby?view=near">Near me</Link>
        <Chip active={f.min != null || f.max != null} onClick={() => setPanel((p) => (p === "price" ? "" : "price"))}>{priceLabel(f)}</Chip>
        <Chip active={f.cat !== "all" || !!f.city} onClick={() => setPanel((p) => (p === "more" ? "" : "more"))}>
          {[CATS.find((c) => c.id === f.cat && c.id !== "all")?.label, f.city].filter(Boolean).join(" · ") || "Category & city"}
        </Chip>
      </div>

      {panel === "dates" && (
        <div className="card flex flex-wrap items-end gap-3 p-4">
          <label className="text-sm">From<input type="date" value={f.from} onChange={(e) => setF((x) => ({ ...x, when: "dates", from: e.target.value }))} className="mt-1 block rounded-xl border border-line bg-input px-3 py-2" /></label>
          <label className="text-sm">To<input type="date" value={f.to} min={f.from || undefined} onChange={(e) => setF((x) => ({ ...x, when: "dates", to: e.target.value }))} className="mt-1 block rounded-xl border border-line bg-input px-3 py-2" /></label>
          <button type="button" onClick={() => setPanel("")} className="rounded-full bg-action px-4 py-2 text-sm font-semibold text-action-fg">Done</button>
        </div>
      )}

      {panel === "price" && (
        <div className="card space-y-3 p-4">
          <p className="text-sm font-semibold">Ticket price: {priceLabel(f)}</p>
          <label className="block text-sm">Lowest
            <input type="range" min={0} max={PRICE_MAX} step={PRICE_STEP} value={f.min ?? 0} onChange={(e) => setF((x) => setPrice(x, Number(e.target.value), x.max))} className="block w-full accent-[var(--gold)]" aria-label="Lowest price" />
          </label>
          <label className="block text-sm">Highest
            <input type="range" min={0} max={PRICE_MAX} step={PRICE_STEP} value={f.max ?? PRICE_MAX} onChange={(e) => setF((x) => setPrice(x, x.min, Number(e.target.value)))} className="block w-full accent-[var(--gold)]" aria-label="Highest price" />
          </label>
          <p className="text-xs text-paper/70">Slide to R{PRICE_MAX} for “and up”.</p>
        </div>
      )}

      {panel === "campus" && (
        <div className="card space-y-2 p-4">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Campus">
            {myCampus && <Chip active={f.campus === "mine"} onClick={() => setF((x) => ({ ...x, campus: x.campus === "mine" ? "" : "mine" }))}>My campus · {myCampus}</Chip>}
          </div>
          {!myCampus && <p className="text-xs text-paper/70"><Link href="/campus" className="text-gold underline">Verify your student email</Link> to get a one-tap My campus chip.</p>}
        </div>
      )}

      {panel === "more" && (
        <div className="card space-y-2 p-4">
          <label className="block text-sm font-semibold">Category
            <select className="mt-1 block min-h-12 w-full rounded-xl border border-line bg-input px-4" value={f.cat}
              onChange={(e) => setF((x) => ({ ...x, cat: e.target.value }))}>
              {CATS.map((c) => <option key={c.id} value={c.id}>{c.id === "all" ? "All categories" : c.label}</option>)}
            </select>
          </label>
          <label className="block text-sm font-semibold">City or town
            <select className="mt-1 block min-h-12 w-full rounded-xl border border-line bg-input px-4" value={f.city}
              onChange={(e) => setF((x) => ({ ...x, city: e.target.value }))}>
              <option value="">All cities and towns</option>
              {cities.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
        </div>
      )}

      <div className="flex items-center justify-between gap-3 text-sm" aria-live="polite">
        <p className="font-semibold">
          {loading && !data ? "Loading…" : resultLabel(total)}
        </p>
        {count > 0 && (
          <button type="button" onClick={() => { setF(EMPTY); setPanel(""); }} className="rounded-full border border-line px-3 py-1.5 font-semibold text-gold">
            Clear all ({count})
          </button>
        )}
      </div>
      {error && <p className="text-sm text-danger">{error}</p>}

      {!loading && !pendingFilters && events.length === 0 && !error && (
        <div className="card space-y-2 p-6 text-center">
          <p className="font-display text-2xl">Nothing matches yet</p>
          <p className="text-paper/70">{count ? "Try removing a chip or widening the distance." : "New events are on the way. Check back soon."}</p>
        </div>
      )}

      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {events.map((e) => (
          <Link key={e.id} href={`/events/${e.slug}`} className="card overflow-hidden hover:border-gold/40">
            <div className="relative h-36 bg-black/40 sm:h-44">
              <Banner src={e.bannerImageUrl} title={e.title} className="h-full" />
              <div className="absolute left-3 top-3 flex flex-wrap gap-2">
                {e.category && <Badge>{e.category}</Badge>}
                {e.campus && <Badge tone="mute">{e.campus}</Badge>}
                {e.studentFriendly && <Badge tone="moss">Students</Badge>}
                {e.soldOut && e.listingType !== "external" && <Badge tone="danger">Sold out</Badge>}
              </div>
            </div>
            <div className="space-y-1 p-4">
              <p className="text-xs text-gold">{whenLabel(e.startDateTime)}</p>
              <h2 className="font-display text-2xl leading-tight">{e.title}</h2>
              <p className="text-sm text-paper/70">{[e.venueName, e.city].filter(Boolean).join(" · ")}</p>
              {e.distanceKm != null && <p className="text-sm font-semibold text-gold">{e.distanceKm < 1 ? "Under 1 km" : `${Math.round(e.distanceKm)} km away`}</p>}
              <p className="pt-2 text-sm font-semibold">
                {cardPriceText(e, e.fromPrice == null ? null : Number(e.fromPrice), (n) => money(n, e.currency || "ZAR"), "Free · RSVP")}
              </p>
            </div>
          </Link>
        ))}
      </div>
      {error && (failedPage === 0 || !data) ? (
        <div className="text-center">
          <button type="button" disabled={loading || pendingFilters} onClick={() => void load(0)} className="inline-flex min-h-11 items-center rounded-full border border-line px-5 text-sm font-semibold text-paper hover:border-gold">
            Try again
          </button>
        </div>
      ) : data && (pendingFilters ? data.hasMore : true) ? (
        <InfiniteSentinel
          hasMore={data.hasMore}
          batch={JSON.stringify([page, filtersToQuery(f)])}
          itemCount={pendingFilters ? 0 : events.length}
          loading={!pendingFilters && loading}
          disabled={pendingFilters}
          error={error}
          onLoadMore={() => load(page + 1)}
          fallbackLabel="Show more"
        />
      ) : null}
    </div>
  );
}
