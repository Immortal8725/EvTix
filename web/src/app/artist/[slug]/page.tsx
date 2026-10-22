import { ProfilePage, profileMetadata } from "@/components/profile-page";

export const revalidate = 30;

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return profileMetadata("artist", slug);
}

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <ProfilePage kind="artist" slug={slug} />;
}
