"use client";

import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { LogIn, Ticket, UserRound } from "lucide-react";
import { getToken, SESSION_EVENT } from "@/lib/api";
import { fetchMyProfile, type SocialProfile } from "@/lib/social";
import { Skeleton } from "@/components/states";
import { InstagramProfile } from "@/components/instagram-profile";

function MyProfileInner() {
  const searchParams = useSearchParams();
  const isPreview = searchParams.get("preview") === "sample";
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [me, setMe] = useState<SocialProfile | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (isPreview) return;
    let live = true;
    const load = () => {
      const authed = !!getToken();
      setSignedIn(authed);
      if (!authed) {
        setMe(null);
        return;
      }
      setError(false);
      fetchMyProfile()
        .then((p) => {
          if (live) setMe({ ...p, isSelf: true });
        })
        .catch(() => {
          if (live) setError(true);
        });
    };
    load();
    window.addEventListener(SESSION_EVENT, load);
    return () => {
      live = false;
      window.removeEventListener(SESSION_EVENT, load);
    };
  }, [isPreview]);

  if (isPreview) {
    return <InstagramProfile handle="kasi_flame_host" isPreview />;
  }

  if (signedIn === null) {
    return (
      <div className="mx-auto max-w-xl px-4 py-8">
        <Skeleton lines={5} label="Loading your profile…" />
      </div>
    );
  }

  if (!signedIn) {
    return (
      <div className="mx-auto max-w-md space-y-5 px-4 py-12 text-center">
        <div className="mx-auto flex size-16 items-center justify-center rounded-full border border-gold/40 bg-gold/10 text-[var(--gold-text)]">
          <UserRound className="size-8" aria-hidden="true" />
        </div>
        <div className="space-y-1.5">
          <h1 className="font-display text-3xl text-paper">Your Azantix Profile</h1>
          <p className="text-sm text-muted">
            Sign in to view your posts grid, manage your shop, and access your tickets in one place.
          </p>
        </div>
        <div className="flex flex-col gap-2.5 sm:flex-row sm:justify-center">
          <Link
            href="/login?next=/profile"
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-action px-5 text-sm font-semibold text-action-fg hover:bg-action-hover"
          >
            <LogIn className="size-4" aria-hidden="true" />
            Sign in
          </Link>
          <Link
            href="/tickets"
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-line bg-[var(--surface)] px-5 text-sm font-semibold text-paper hover:border-gold"
          >
            <Ticket className="size-4 text-[var(--gold-text)]" aria-hidden="true" />
            My Tickets
          </Link>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="mx-auto max-w-md space-y-4 px-4 py-12 text-center">
        <h1 className="font-display text-2xl text-paper">Could not load your profile</h1>
        <p className="text-sm text-muted">Please check your connection or visit My Tickets.</p>
        <Link
          href="/tickets"
          className="inline-flex min-h-11 items-center rounded-xl bg-action px-5 text-sm font-semibold text-action-fg hover:bg-action-hover"
        >
          Open My Tickets
        </Link>
      </div>
    );
  }

  if (!me) {
    return (
      <div className="mx-auto max-w-xl px-4 py-8">
        <Skeleton lines={5} label="Loading your profile…" />
      </div>
    );
  }

  return <InstagramProfile handle={me.handle} initialProfile={me} />;
}

export default function MyProfilePage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-xl px-4 py-8"><Skeleton lines={5} label="Loading your profile…" /></div>}>
      <MyProfileInner />
    </Suspense>
  );
}
