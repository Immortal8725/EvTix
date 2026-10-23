import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { fetchProfile } from "@/lib/server";
import { siteUrl } from "@/lib/site";
import { KIND_LABEL, profilePath, ProfileKind } from "@/lib/profiles";
import { ProfileView } from "@/components/profile-view";
import { ROBOTS_INDEX } from "@/lib/robots";

export async function profileMetadata(kind: ProfileKind, slug: string): Promise<Metadata> {
  const p = await fetchProfile(kind, slug);
  if (!p) return { title: KIND_LABEL[kind] };
  const next = p.events[0];
  const description =
    (p.bio ? p.bio.slice(0, 150) : `${p.name} on Azantix.`) +
    (next ? ` Next: ${next.title}.` : "") +
    ` Follow to hear first about new events.`;
  const canonical = profilePath(kind, p.slug);
  return {
    title: `${p.name} · ${KIND_LABEL[kind]} · Azantix`,
    description,
    alternates: { canonical },
    robots: ROBOTS_INDEX,
    openGraph: {
      title: p.name,
      description,
      url: canonical,
      type: "profile",
      siteName: "Azantix",
      images: p.photoUrl ? [{ url: p.photoUrl }] : undefined,
    },
    twitter: { card: p.photoUrl ? "summary_large_image" : "summary", title: p.name, description },
  };
}

export async function ProfilePage({ kind, slug }: { kind: ProfileKind; slug: string }) {
  const p = await fetchProfile(kind, slug);
  if (!p) notFound();
  return <ProfileView initial={p} pageUrl={siteUrl + profilePath(kind, p.slug)} />;
}
