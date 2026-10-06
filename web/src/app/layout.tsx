import type { Metadata } from "next";
import { Fraunces, Outfit } from "next/font/google";
import type { ReactNode } from "react";
import { AppToaster } from "@/components/toaster";
import { Shell } from "@/components/shell";
import { siteUrl } from "@/lib/site";
import { themeBoot } from "@/lib/theme";
import "./globals.css";

const display = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
});

const sans = Outfit({
  variable: "--font-outfit",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: "Azantix — Access, Elevated.",
  description: "Access, Elevated. Tickets, events, and nightlife. Create events, sell GA/VIP/Early Bird, pay the South African way, deliver tickets on WhatsApp, and scan offline at the gate.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${sans.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        <script dangerouslySetInnerHTML={{ __html: themeBoot }} />
        <div className="pointer-events-none fixed inset-0 grain opacity-40" />
        <Shell>{children}</Shell>
        <AppToaster />
      </body>
    </html>
  );
}
