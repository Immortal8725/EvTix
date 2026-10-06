import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  htmlLimitedBots: /WhatsApp|facebookexternalhit|Facebot|Twitterbot|Slackbot|LinkedInBot|Discordbot|TelegramBot|Googlebot/i,
  allowedDevOrigins: ["127.0.0.1", "localhost", "::1"],
  images: {
    remotePatterns: [{ protocol: "https", hostname: "images.unsplash.com" }],
  },
  async rewrites() {
    return [
      { source: "/api/v1/scan/:path*", destination: "http://127.0.0.1:18081/api/v1/scan/:path*" },
      { source: "/api/v1/:path*", destination: "http://127.0.0.1:18080/api/v1/:path*" },
    ];
  },
};

export default nextConfig;
