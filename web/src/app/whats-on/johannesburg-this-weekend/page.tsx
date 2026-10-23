import { WeeklyPage, weeklyMetadata } from "@/components/seo-landing";

export const revalidate = 300;
const PATH = "/whats-on/johannesburg-this-weekend";

export function generateMetadata() {
  return weeklyMetadata(PATH);
}

export default function Page() {
  return <WeeklyPage path={PATH} />;
}
