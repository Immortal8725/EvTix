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
    : "ACCESS, ELEVATED.";
  const place = event ? `${event.venueName}, ${event.city}` : "Event activities & ticket selling";
  const prices = (event?.ticketTypes || []).map((t) => Number(t.price)).filter((n) => !Number.isNaN(n));
  const from = prices.length ? Math.min(...prices) : null;
  const price = from == null ? "" : from === 0 ? "Free" : `From R${Math.round(from)}`;
  const [display, sans, mark] = await Promise.all([
    readFile(join(process.cwd(), "src/fonts/Syne-700.ttf")),
    readFile(join(process.cwd(), "src/fonts/Outfit-500.ttf")),
    readFile(join(process.cwd(), "public/brand/ax-512.png")),
  ]);
  const markSrc = `data:image/png;base64,${mark.toString("base64")}`;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          background: "#0A0A0A",
          color: "#FFFFFF",
          position: "relative",
        }}
      >
        <div
          style={{
            position: "absolute",
            left: 180,
            top: -80,
            width: 520,
            height: 420,
            background: "radial-gradient(circle, rgba(212,175,55,0.28), rgba(212,175,55,0) 70%)",
            display: "flex",
          }}
        />
        <img alt="Azantix" src={markSrc} width={148} height={148} style={{ position: "absolute", left: 72, top: 72 }} />
        <div
          style={{
            position: "absolute",
            left: 250,
            top: 86,
            display: "flex",
            fontFamily: "Syne",
            fontSize: 28,
            letterSpacing: 6,
            color: "#E8D3A8",
          }}
        >
          AZANTIX
        </div>
        <div
          style={{
            position: "absolute",
            left: 72,
            top: 250,
            width: 720,
            display: "flex",
            flexDirection: "column",
          }}
        >
          <div style={{ display: "flex", fontFamily: "Syne", fontSize: 68, lineHeight: 1.02, color: "#FFFFFF" }}>{title}</div>
          <div style={{ display: "flex", marginTop: 22, fontFamily: "Outfit", fontSize: 32, color: "#D4AF37" }}>{when}</div>
          <div style={{ display: "flex", marginTop: 8, fontFamily: "Outfit", fontSize: 28, color: "#E8D3A8" }}>{place}</div>
        </div>
        <div style={{ position: "absolute", left: 72, bottom: 56, display: "flex", alignItems: "center" }}>
          {price ? (
            <div
              style={{
                display: "flex",
                background: "#D4AF37",
                color: "#0A0A0A",
                fontFamily: "Outfit",
                fontSize: 28,
                fontWeight: 700,
                padding: "10px 20px",
                borderRadius: 999,
              }}
            >
              {price}
            </div>
          ) : null}
        </div>
        <div
          style={{
            position: "absolute",
            right: 72,
            bottom: 64,
            display: "flex",
            fontFamily: "Outfit",
            fontSize: 22,
            letterSpacing: 3,
            color: "#E8D3A8",
          }}
        >
          ACCESS, ELEVATED.
        </div>
      </div>
    ),
    {
      ...size,
      fonts: [
        { name: "Syne", data: display, weight: 700, style: "normal" },
        { name: "Outfit", data: sans, weight: 500, style: "normal" },
      ],
    },
  );
}
