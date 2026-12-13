import { createFileRoute } from "@tanstack/react-router";
import { ClaimedProfile } from "@/components/azantix/claimed-profile";

export const Route = createFileRoute("/affiliates/$slug")({
  component: function AffiliatePage() {
    const { slug } = Route.useParams();
    return <ClaimedProfile kind="affiliate" slug={slug} />;
  },
});
