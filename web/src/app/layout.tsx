import type { Metadata } from "next";
import { Fraunces, Outfit } from "next/font/google";
import type { ReactNode } from "react";
import { Toaster } from "sonner";
import "./globals.css";
import { Shell } from "@/components/shell";

const display = Fraunces({
  variable: "--font-display",
  subsets: ["latin"],
});

const sans = Outfit({
  variable: "--font-sans",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Vula — SA event tickets that still scan when the signal dies",
  description: "Create events, sell GA/VIP/Early Bird, pay the South African way, deliver tickets on WhatsApp, and scan offline at the gate.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${sans.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        <div className="pointer-events-none fixed inset-0 grain opacity-40" />
        <Shell>{children}</Shell>
        <Toaster theme="dark" position="top-center" />
      </body>
    </html>
  );
}
