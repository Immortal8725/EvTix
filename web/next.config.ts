import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  htmlLimitedBots: /WhatsApp|facebookexternalhit|Facebot|Twitterbot|Slackbot|LinkedInBot|Discordbot|TelegramBot|Googlebot/i,
  allowedDevOrigins: ["127.0.0.1", "localhost", "::1"],
  images: {
    remotePatterns: [{ protocol: "https", hostname: "images.unsplash.com" }],
  },
  async rewrites() {
    const api = (process.env.API_INTERNAL_URL || "http://127.0.0.1:18080").replace(/\/$/, "");
    const scan = (process.env.SCAN_INTERNAL_URL || "http://127.0.0.1:18081").replace(/\/$/, "");
    return [
      { source: "/api/v1/scan/:path*", destination: `${scan}/api/v1/scan/:path*` },
      { source: "/api/v1/:path*", destination: `${api}/api/v1/:path*` },
    ];
  },
};

export default nextConfig;
