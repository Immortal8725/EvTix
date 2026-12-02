import { ImageResponse } from "next/og";

// Default share image for pages that do not set their own (event pages with a poster still win).
// Plain brand text only: no ratings, sales numbers or other claims.
export const alt = "Azantix: event tickets in South Africa";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: "80px",
          background: "#0c0906",
          color: "#f5efe6",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ fontSize: 104, fontWeight: 800, color: "#e4b93b" }}>Azantix</div>
        <div style={{ fontSize: 50, marginTop: 24, maxWidth: 1000 }}>Event tickets in South Africa</div>
        <div style={{ fontSize: 32, marginTop: 28, color: "#cfc6b8" }}>Gigs, church and campus events. Tickets that still scan when the signal dies.</div>
        <div style={{ fontSize: 28, marginTop: 48, color: "#e4b93b" }}>www.azantix.co.za</div>
      </div>
    ),
    size,
  );
}
