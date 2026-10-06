import type { Metadata, Viewport } from "next";
import { Outfit } from "next/font/google";
import type { ReactNode } from "react";
import { AppToaster } from "@/components/toaster";
import { Shell } from "@/components/shell";
import { siteUrl } from "@/lib/site";
import "./globals.css";

const sans = Outfit({
  variable: "--font-outfit",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: "Azantix — Access, Elevated.",
  description:
    "Access, Elevated. Tickets, events, and nightlife — create events, sell GA, VIP, and Early Bird, pay the South African way, deliver tickets on WhatsApp, and scan offline at the gate.",
  applicationName: "Azantix",
  openGraph: {
    title: "Azantix — Access, Elevated.",
    description: "Access, Elevated. Tickets · Events · Nightlife.",
    siteName: "Azantix",
  },
};

export const viewport: Viewport = {
  themeColor: "#0B1026",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        <div className="pointer-events-none fixed inset-0 grain opacity-40" />
        <Shell>{children}</Shell>
        <AppToaster />
      </body>
    </html>
  );
}
