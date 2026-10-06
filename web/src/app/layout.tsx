import type { Metadata, Viewport } from "next";
import { Outfit, Syne } from "next/font/google";
import type { ReactNode } from "react";
import { AppToaster } from "@/components/toaster";
import { Shell } from "@/components/shell";
import { siteUrl } from "@/lib/site";
import "./globals.css";

const display = Syne({
  variable: "--font-syne",
  subsets: ["latin"],
  weight: ["500", "600", "700", "800"],
});

const sans = Outfit({
  variable: "--font-outfit",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: "Azantix — SA event tickets that still scan when the signal dies",
  description: "Create events, sell GA/VIP/Early Bird, pay the South African way, deliver tickets on WhatsApp, and scan offline at the gate.",
  applicationName: "Azantix",
  icons: {
    icon: [
      { url: "/brand/favicon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/brand/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/brand/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/brand/apple-touch-icon.png", sizes: "180x180" }],
  },
};

export const viewport: Viewport = {
  themeColor: "#0A0A0A",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${sans.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        <div className="pointer-events-none fixed inset-0 grain opacity-40" />
        <Shell>{children}</Shell>
        <AppToaster />
      </body>
    </html>
  );
}
