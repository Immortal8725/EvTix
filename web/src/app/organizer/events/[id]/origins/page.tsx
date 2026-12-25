"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { api, getToken } from "@/lib/api";
import { OsmMap } from "@/components/osm-map";
import { cityCenter } from "@/lib/nearby";

type Bucket = { level: "city" | "province" | "other"; name: string; province: string | null; buyers: number };
type Origins = { minBucket: number; buckets: Bucket[]; buyers: number; someHidden: boolean };

const PROVINCES: Record<string, [number, number]> = {
  Gauteng: [-26.27, 28.11],
  Limpopo: [-23.4, 29.42],
  Mpumalanga: [-25.57, 30.53],
  "North west": [-26.66, 25.28],
  "Free state": [-28.45, 26.8],
  "Kwazulu-natal": [-29.0, 30.5],
  "Eastern cape": [-32.3, 26.4],
  "Western cape": [-33.2, 19.0],
  "Northern cape": [-29.0, 21.8],
};

export default function OriginsPage() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<Origins | null>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (!getToken()) return setErr("Log in as the organiser to see where explorers come from.");
    api<Origins>(`/api/v1/organizer/events/${id}/buyer-origins`).then(setData).catch((e) => setErr((e as Error).message));
  }, [id]);

  const heat = (data?.buckets ?? [])
    .map((bucket) => {
      const at = bucket.level === "city" ? cityCenter(bucket.name) : PROVINCES[bucket.province || bucket.name];
      if (!at) return null;
      return { lat: at[0], lng: at[1], weight: bucket.buyers };
    })
    .filter((spot): spot is { lat: number; lng: number; weight: number } => !!spot);

  return (
    <main className="mx-auto max-w-3xl p-4 space-y-4">
      <Link href={`/organizer/events/${id}/insights`} className="text-sm underline">← Back to insights</Link>
      <h1 className="text-2xl font-semibold">Where explorers come from</h1>
      <p className="text-sm opacity-80">
        From the city and province on explorers&apos; profiles. To protect privacy, a place only shows once {data?.minBucket ?? 10} or more
        explorers came from it; smaller places are grouped into their province or &quot;Other areas&quot;.
      </p>
      {err && <p role="alert">{err}</p>}
      {data && data.buckets.length === 0 && <p>Not enough explorers yet to show this safely.</p>}
      {data && data.buckets.length > 0 && (
        <>
          <OsmMap
            centerLat={heat[0]?.lat ?? -28.9}
            centerLng={heat[0]?.lng ?? 24.7}
            pins={[]}
            heat={heat}
            heightClass="h-80"
          />
          <table className="w-full text-sm">
            <thead><tr><th className="text-left">Place</th><th className="text-left">Province</th><th className="text-right">Explorers</th></tr></thead>
            <tbody>
              {data.buckets.map((b) => (
                <tr key={b.level + b.name}>
                  <td>{b.level === "province" ? `Elsewhere in ${b.name}` : b.name}</td>
                  <td>{b.province ?? ""}</td>
                  <td className="text-right">{b.buyers}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="text-sm opacity-80">{data.buyers} explorers in total{data.someHidden ? ", with a few in small groups left out." : "."}</p>
        </>
      )}
    </main>
  );
}
