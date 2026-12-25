import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

export const runtime = "nodejs";
export const alt = "Azantix: event tickets in South Africa";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** Default share card for pages with no picture of their own. Obsidian, Cream and Rich Gold, like the rest of Azantix. */
export default async function Image() {
  const [display, sans] = await Promise.all([
    readFile(join(process.cwd(), "src/fonts/Fraunces-600.ttf")),
    readFile(join(process.cwd(), "src/fonts/Outfit-500.ttf")),
  ]);
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "center", padding: "0 96px", background: "#121212", color: "#F5F2EB" }}>
        <div style={{ display: "flex", fontFamily: "Fraunces", fontSize: 150, color: "#C5A880" }}>
          Azantix<span style={{ color: "#C5A880" }}>.</span>
        </div>
        <div style={{ display: "flex", marginTop: 24, fontFamily: "Outfit", fontSize: 44, color: "#F5F2EB" }}>Event tickets in South Africa</div>
        <div style={{ display: "flex", marginTop: 16, fontFamily: "Outfit", fontSize: 30, color: "#A3A098" }}>
          Gigs, church and campus events. Tickets that still scan when the signal drops.
        </div>
      </div>
    ),
    {
      ...size,
      fonts: [
        { name: "Fraunces", data: display, weight: 600, style: "normal" },
        { name: "Outfit", data: sans, weight: 500, style: "normal" },
      ],
    },
  );
}
