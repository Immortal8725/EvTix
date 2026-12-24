"use client";

import { useParams, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { Skeleton } from "@/components/states";
import { InstagramProfile } from "@/components/instagram-profile";
import { normalizeHandle } from "@/lib/social";

function PublicProfileInner() {
  const params = useParams<{ handle: string }>();
  const searchParams = useSearchParams();
  const isPreview = searchParams.get("preview") === "sample";
  const rawHandle = typeof params?.handle === "string" ? decodeURIComponent(params.handle) : "";
  const handle = normalizeHandle(rawHandle);

  return <InstagramProfile handle={handle} isPreview={isPreview} />;
}

export default function PublicProfilePage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-xl px-4 py-8"><Skeleton lines={5} label="Loading profile…" /></div>}>
      <PublicProfileInner />
    </Suspense>
  );
}
