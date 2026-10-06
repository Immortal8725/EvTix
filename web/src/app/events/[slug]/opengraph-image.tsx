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
          flexDirection: "column",
          background: "#0A0A0A",
          color: "#FFFFFF",
          padding: "56px 72px 48px",
          position: "relative",
        }}
      >
        <div
          style={{
            position: "absolute",
            left: 160,
            top: -120,
            width: 560,
            height: 420,
            background: "radial-gradient(circle, rgba(212,175,55,0.28), rgba(212,175,55,0) 70%)",
            display: "flex",
          }}
        />
        <div style={{ display: "flex", alignItems: "center" }}>
          <img alt="Azantix" src={markSrc} width={112} height={112} />
          <div style={{ display: "flex", flexDirection: "column", marginLeft: 28 }}>
            <div style={{ display: "flex", fontFamily: "Syne", fontSize: 28, letterSpacing: 6, color: "#E8D3A8" }}>AZANTIX</div>
            <div style={{ display: "flex", marginTop: 12, width: 220, height: 2, background: "#D4AF37" }} />
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", marginTop: 36, width: 1040 }}>
          <div style={{ display: "flex", fontFamily: "Syne", fontSize: 58, lineHeight: 1.05, color: "#FFFFFF" }}>{title}</div>
          <div style={{ display: "flex", marginTop: 18, fontFamily: "Outfit", fontSize: 30, color: "#D4AF37" }}>{when}</div>
          <div style={{ display: "flex", marginTop: 8, fontFamily: "Outfit", fontSize: 26, color: "#E8D3A8" }}>{place}</div>
        </div>
        <div style={{ display: "flex", flex: 1 }} />
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          {price ? (
            <div
              style={{
                display: "flex",
                background: "#D4AF37",
                color: "#0A0A0A",
                fontFamily: "Outfit",
                fontSize: 26,
                fontWeight: 700,
                padding: "10px 22px",
                borderRadius: 999,
              }}
            >
              {price}
            </div>
          ) : (
            <div style={{ display: "flex" }} />
          )}
          <div style={{ display: "flex", fontFamily: "Outfit", fontSize: 22, letterSpacing: 3, color: "#E8D3A8" }}>
            ACCESS, ELEVATED.
          </div>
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
