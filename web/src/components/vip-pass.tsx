"use client";

import { QRCodeSVG } from "qrcode.react";
import { AxMark } from "@/components/brand-mark";

/** The pocket pass from the brand board: obsidian canvas, glowing gold QR, access line. */
export function VipPass({
  value,
  access,
  caption,
  sealed,
  note,
}: {
  value?: string;
  access: string;
  caption?: string;
  sealed?: boolean;
  note?: string;
}) {
  return (
    <div className="vip-phone">
      <AxMark className="mx-auto h-16 w-16" title="Azantix" />
      <p className="mt-3 font-display text-[1.65rem] tracking-[0.28em]">AZANTIX</p>
      <div className="gold-rule mx-auto mt-3 w-28" />
      <p className="mt-3 text-[10px] uppercase tracking-[0.28em] text-champagne">Event activities & ticket selling</p>
      <div className="qr-glow mx-auto mt-6">
        {sealed ? (
          <div className="grid h-[232px] w-[232px] place-items-center px-6">
            <div>
              <p className="font-display text-3xl tracking-[0.14em] text-gold">SEALED</p>
              <p className="mt-2 text-sm text-champagne">{note || "The QR opens closer to the event."}</p>
            </div>
          </div>
        ) : value ? (
          <QRCodeSVG value={value} size={232} level="M" bgColor="#0A0A0A" fgColor="#E8D3A8" />
        ) : (
          <div className="grid h-[232px] w-[232px] place-items-center px-6 text-sm text-champagne">
            QR unavailable for this status
          </div>
        )}
      </div>
      <p className="mt-5 font-display text-lg tracking-[0.32em] text-gold">{access}</p>
      {caption ? <p className="mt-1 text-xs tracking-[0.2em] text-champagne">{caption}</p> : null}
    </div>
  );
}
