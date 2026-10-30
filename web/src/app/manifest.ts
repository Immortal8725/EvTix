import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Azantix",
    short_name: "Azantix",
    description: "SA event tickets that still scan when the signal dies",
    start_url: "/tickets",
    display: "standalone",
    background_color: "#f6f3fb",
    theme_color: "#6b4fbb",
    icons: [{ src: "/favicon.ico", sizes: "any", type: "image/x-icon" }],
  };
}
