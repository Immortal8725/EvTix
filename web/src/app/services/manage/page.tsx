import type { Metadata } from "next";
import { ListingManager } from "@/components/listing-manager";

export const metadata: Metadata = {
  title: "My Services | Azantix",
  description: "Create your service profile and manage the services, rates and availability you offer on Azantix.",
  robots: { index: false, follow: false },
};

export default function ManageServicesPage() {
  return <ListingManager mode="services" />;
}
