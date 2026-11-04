"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { api, getToken } from "@/lib/api";

type Bucket = { level: "city" | "province" | "other"; name: string; province: string | null; buyers: number };
type Origins = { minBucket: number; buckets: Bucket[]; buyers: number; someHidden: boolean };

// Rough province centres on a 0–100 box over South Africa, for the bubble map.
const PROVINCES: Record<string, [number, number]> = {
  Gauteng: [62, 30], Limpopo: [66, 12], Mpumalanga: [74, 30], "North west": [48, 30], "Free state": [54, 48],
  "Kwazulu-natal": [78, 50], "Eastern cape": [60, 72], "Western cape": [22, 82], "Northern cape": [28, 52],
};

export default function OriginsPage() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<Origins | null>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (!getToken()) return setErr("Log in as the organiser to see where buyers come from.");
    api<Origins>(`/api/v1/organizer/events/${id}/buyer-origins`).then(setData).catch((e) => setErr((e as Error).message));
  }, [id]);

  const byProvince: Record<string, number> = {};
  data?.buckets.forEach((b) => {
    if (b.province) byProvince[b.province] = (byProvince[b.province] ?? 0) + b.buyers;
  });
  const top = Math.max(1, ...Object.values(byProvince));

  return (
    <main className="mx-auto max-w-3xl p-4 space-y-4">
      <Link href={`/organizer/events/${id}/insights`} className="text-sm underline">← Back to insights</Link>
      <h1 className="text-2xl font-semibold">Where buyers come from</h1>
      <p className="text-sm opacity-80">
        From the city and province on buyers&apos; profiles. To protect privacy, a place only shows once {data?.minBucket ?? 10} or more
        buyers came from it; smaller places are grouped into their province or &quot;Other areas&quot;.
      </p>
      {err && <p role="alert">{err}</p>}
      {data && data.buckets.length === 0 && <p>Not enough buyers yet to show this safely.</p>}
      {data && data.buckets.length > 0 && (
        <>
          <svg viewBox="0 0 100 100" className="w-full max-w-md rounded-xl bg-white/5" role="img" aria-label="Map of buyers by province">
            {Object.entries(byProvince).map(([p, n]) => {
              const at = PROVINCES[p];
              if (!at) return null;
              return (
                <g key={p}>
                  <circle cx={at[0]} cy={at[1]} r={3 + 9 * Math.sqrt(n / top)} fill="#b8a6f0" fillOpacity={0.6} />
                  <text x={at[0]} y={at[1] + 1} fontSize="3" textAnchor="middle">{n}</text>
                </g>
              );
            })}
          </svg>
          <table className="w-full text-sm">
            <thead><tr><th className="text-left">Place</th><th className="text-left">Province</th><th className="text-right">Buyers</th></tr></thead>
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
          <p className="text-sm opacity-80">{data.buyers} buyers in total{data.someHidden ? ", with a few in small groups left out." : "."}</p>
        </>
      )}
    </main>
  );
}
