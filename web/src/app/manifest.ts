import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Azantix",
    short_name: "Azantix",
    description: "SA event tickets that still scan when the signal dies",
    start_url: "/tickets",
    display: "standalone",
    background_color: "#f6f2ea",
    theme_color: "#0c0b09",
    icons: [
      { src: "/azantix-icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/azantix-icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/azantix-icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
