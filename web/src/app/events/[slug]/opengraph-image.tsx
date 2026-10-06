import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { fetchEvent } from "@/lib/server";

export const runtime = "nodejs";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function OpenGraphImage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const event = await fetchEvent(slug);
  const title = event?.title || "Azantix";
  const when = event?.startDateTime
    ? new Intl.DateTimeFormat("en-ZA", { weekday: "short", day: "numeric", month: "short" }).format(new Date(event.startDateTime))
    : "";
  const place = event ? `${event.venueName}, ${event.city}` : "";
  const prices = (event?.ticketTypes || []).map((t) => Number(t.price)).filter((n) => !Number.isNaN(n));
  const from = prices.length ? Math.min(...prices) : null;
  const price = from == null ? "" : from === 0 ? "Free" : `From R${Math.round(from)}`;
  const [display, sans, logo] = await Promise.all([
    readFile(join(process.cwd(), "src/fonts/Outfit-Medium.ttf")),
    readFile(join(process.cwd(), "src/fonts/Outfit-Medium.ttf")),
    readFile(join(process.cwd(), "public/brand/wordmark-dark-tagline.png")),
  ]);
  const logoSrc = `data:image/png;base64,${logo.toString("base64")}`;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          background: "#0B1026",
          color: "#FFFFFF",
          position: "relative",
        }}
      >
        <div
          style={{
            position: "absolute",
            left: 285,
            top: 0,
            width: 630,
            height: 630,
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            padding: "48px",
          }}
        >
          <div style={{ display: "flex", fontFamily: "Outfit", fontSize: 64, lineHeight: 1.05, color: "#FFFFFF" }}>
            {title}
          </div>
          <div style={{ display: "flex", marginTop: 28, fontFamily: "Outfit", fontSize: 32, color: "#7EB6FF" }}>
            {when}
          </div>
        </div>
        <div style={{ position: "absolute", left: 72, bottom: 56, display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", fontFamily: "Outfit", fontSize: 28, color: "#C5D0E6" }}>{place}</div>
          {price ? (
            <div
              style={{
                display: "flex",
                marginTop: 18,
                background: "#1E6BFF",
                color: "#FFFFFF",
                fontFamily: "Outfit",
                fontSize: 28,
                fontWeight: 700,
                padding: "8px 18px",
                borderRadius: 999,
              }}
            >
              {price}
            </div>
          ) : null}
        </div>
        <div style={{ position: "absolute", right: 64, bottom: 40, display: "flex" }}>
          <img src={logoSrc} alt="" width={440} height={97} />
        </div>
      </div>
    ),
    {
      ...size,
      fonts: [
        { name: "Outfit", data: display, weight: 500, style: "normal" },
        { name: "Outfit", data: sans, weight: 500, style: "normal" },
      ],
    },
  );
}
