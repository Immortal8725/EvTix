"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Users } from "lucide-react";
import { toast } from "sonner";
import { getToken, when } from "@/lib/api";
import { joinSquadByCode, previewSquadInvite, type SquadInvitePreview } from "@/lib/social-phases";

export default function SquadJoinPage() {
  const params = useParams<{ code: string }>();
  const router = useRouter();
  const code = typeof params?.code === "string" ? params.code : "";
  const [preview, setPreview] = useState<SquadInvitePreview | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [joining, setJoining] = useState(false);

  useEffect(() => {
    if (!code) return;
    previewSquadInvite(code).then(setPreview).catch(() => setNotFound(true));
  }, [code]);

  async function join() {
    if (!getToken()) {
      router.push("/login?next=" + encodeURIComponent("/squads/join/" + code));
      return;
    }
    setJoining(true);
    try {
      const sq = await joinSquadByCode(code);
      toast.success("Joined " + sq.name);
      router.push("/squads/" + sq.id);
    } catch (e) {
      toast.error((e as Error).message || "Could not join squad.");
      setJoining(false);
    }
  }

  if (notFound) {
    return (
      <div className="mx-auto max-w-md space-y-4 py-10 text-center">
        <h1 className="font-display text-3xl">Squad invite not found</h1>
        <p className="text-sm text-muted">This squad join link may have expired or been mistyped.</p>
        <Link href="/squads" className="inline-flex min-h-10 items-center rounded-xl bg-action px-5 text-sm font-semibold text-action-fg">View your squads</Link>
      </div>
    );
  }

  if (!preview) return <p className="py-10 text-center text-sm text-muted">Loading squad invite…</p>;

  return (
    <div className="mx-auto max-w-md py-6">
      <div className="card space-y-4 p-6 text-center">
        <span className="mx-auto flex size-14 items-center justify-center rounded-full bg-gold/15 text-gold">
          <Users className="size-7" aria-hidden="true" />
        </span>
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-gold">Squad invite</p>
          <h1 className="mt-1 font-display text-3xl text-paper">{preview.name}</h1>
          {preview.description && <p className="mt-1 text-sm text-muted">{preview.description}</p>}
          <p className="mt-2 text-xs text-muted">{preview.memberCount} {preview.memberCount === 1 ? "person" : "people"} already in this squad</p>
        </div>
        {preview.event && (
          <div className="rounded-xl border border-line bg-[var(--surface)] p-3 text-left">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-gold">Planning for</p>
            <p className="text-sm font-semibold text-paper">{preview.event.title}</p>
            {preview.event.startDateTime && <p className="text-xs text-muted">{when(preview.event.startDateTime)}</p>}
          </div>
        )}
        <button type="button" disabled={joining} onClick={join} className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-action px-5 text-sm font-semibold text-action-fg hover:bg-action-hover disabled:opacity-60">
          {joining ? "Joining…" : "Join squad"}
        </button>
      </div>
    </div>
  );
}
