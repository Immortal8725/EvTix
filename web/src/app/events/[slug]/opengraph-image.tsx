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
  const [display, sans] = await Promise.all([
    readFile(join(process.cwd(), "src/fonts/Fraunces-600.ttf")),
    readFile(join(process.cwd(), "src/fonts/Outfit-500.ttf")),
  ]);

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          background: "#0c0906",
          color: "#f6efe3",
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
          <div style={{ display: "flex", fontFamily: "Fraunces", fontSize: 64, lineHeight: 1.05, color: "#f6efe3" }}>
            {title}
          </div>
          <div style={{ display: "flex", marginTop: 28, fontFamily: "Outfit", fontSize: 32, color: "#e4b93b" }}>
            {when}
          </div>
        </div>
        <div style={{ position: "absolute", left: 72, bottom: 56, display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", fontFamily: "Outfit", fontSize: 28, color: "#d9cbb6" }}>{place}</div>
          {price ? (
            <div
              style={{
                display: "flex",
                marginTop: 18,
                background: "#e4b93b",
                color: "#0c0906",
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
        <div style={{ position: "absolute", right: 72, bottom: 56, display: "flex", fontFamily: "Fraunces", fontSize: 36 }}>
          Azantix.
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
