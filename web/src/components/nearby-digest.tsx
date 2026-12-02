import Link from "next/link";
import { Badge } from "@/components/ui";
import { when } from "@/lib/api";
import { SOLD_ELSEWHERE, parseDigest } from "@/lib/nearby-alerts";

/** One nearby-alert message: each event links to its page; external listings show "Tickets sold elsewhere". */
export function DigestCard({ body, sentAt }: { body: string; sentAt?: string }) {
  const d = parseDigest(body);
  return (
    <li className="card space-y-3 border-gold/40 p-4" data-testid="nearby-digest">
      <div className="flex items-center justify-between gap-2">
        <p className="font-display text-xl">{d.title}</p>
        <Badge>Nearby</Badge>
      </div>
      <p className="text-sm text-paper/80">{d.intro}</p>
      <ul className="space-y-2">
        {d.items.map((it, i) => (
          <li key={i} className="rounded-2xl border border-line bg-surface/60 p-3 text-sm">
            {it.href ? (
              <Link href={it.href} className="font-semibold hover:text-gold">{it.text.split(" · ")[0]}</Link>
            ) : (
              <span className="font-semibold">{it.text.split(" · ")[0]}</span>
            )}
            <p className="text-paper/75">{it.text.split(" · ").slice(1).filter((p) => !p.startsWith(SOLD_ELSEWHERE)).join(" · ")}</p>
            {it.soldElsewhere ? (
              <p className="mt-1"><Badge tone="mute">{it.text.split(" · ").find((p) => p.startsWith(SOLD_ELSEWHERE))}</Badge></p>
            ) : null}
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted">
        {sentAt ? `${when(sentAt)} · ` : ""}
        <Link href="/account/nearby-alerts" className="underline">Nearby alert settings</Link>
      </p>
    </li>
  );
}
