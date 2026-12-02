import { StatusBanner } from "@/components/status-banner";
import type { Metadata } from "next";
import { Fraunces, Outfit } from "next/font/google";
import type { ReactNode } from "react";
import { AppToaster } from "@/components/toaster";
import { Shell } from "@/components/shell";
import { themeBootScript } from "@/components/theme-toggle";
import { RegisterSW } from "@/components/pwa";
import { AreaCheck } from "@/components/area-check";
import { dataSaverBootScript } from "@/lib/reach";
import { siteUrl } from "@/lib/site";
import "./globals.css";
import { LangProvider } from "@/lib/i18n";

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
  title: "Azantix: SA event tickets that still scan when the signal dies",
  description: "Create events, sell GA/VIP/Early Bird, pay the South African way, deliver tickets on WhatsApp, and scan offline at the gate.",
  robots: { index: true, follow: true, googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1 } },
  openGraph: { siteName: "Azantix", locale: "en_ZA", type: "website" },
  twitter: { card: "summary_large_image" },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en-ZA" className={`${display.variable} ${sans.variable} h-full antialiased`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeBootScript + ";" + dataSaverBootScript }} />
      </head>
      <body className="min-h-full flex flex-col">
        <a href="#main" className="skip-link">Skip to main content</a>
        <div aria-hidden="true" className="pointer-events-none fixed inset-0 grain opacity-40" />
        <StatusBanner />
        <LangProvider><Shell>{children}</Shell></LangProvider>
        <AppToaster />
        <RegisterSW />
        <AreaCheck />
      </body>
    </html>
  );
}
