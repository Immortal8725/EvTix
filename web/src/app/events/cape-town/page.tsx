import { LandingPage, landingMetadata } from "@/components/seo-landing";

export const revalidate = 300;
const PATH = "/events/cape-town";

export function generateMetadata() {
  return landingMetadata(PATH);
}

export default function Page() {
  return <LandingPage path={PATH} />;
}
