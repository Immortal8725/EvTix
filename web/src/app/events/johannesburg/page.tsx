import { LandingPage, landingMetadata } from "@/components/seo-landing";

export const revalidate = 300;
const PATH = "/events/johannesburg";

export function generateMetadata() {
  return landingMetadata(PATH);
}

export default function Page() {
  return <LandingPage path={PATH} />;
}
