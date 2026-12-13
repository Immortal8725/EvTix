import { createFileRoute } from "@tanstack/react-router";
import { ClaimedProfile } from "@/components/azantix/claimed-profile";

export const Route = createFileRoute("/societies/$slug")({
  component: function SocietyPage() {
    const { slug } = Route.useParams();
    return <ClaimedProfile kind="society" slug={slug} />;
  },
});
