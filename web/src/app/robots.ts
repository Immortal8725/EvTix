import type { MetadataRoute } from "next";
import { ROBOTS_DISALLOW, absUrl, canonicalOrigin } from "@/lib/seo";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ROBOTS_DISALLOW }],
    sitemap: absUrl("/sitemap.xml"),
    host: canonicalOrigin(),
  };
}
