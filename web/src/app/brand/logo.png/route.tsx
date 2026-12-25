import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

export const runtime = "nodejs";
export const revalidate = 86400;

/** Square wordmark for search results (Organization.logo). Same type and colours as the site header. */
export async function GET() {
  const display = await readFile(join(process.cwd(), "src/fonts/Fraunces-600.ttf"));
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#121212", color: "#C5A880", fontFamily: "Fraunces", fontSize: 150 }}>
        Az<span style={{ color: "#C5A880" }}>.</span>
      </div>
    ),
    { width: 512, height: 512, fonts: [{ name: "Fraunces", data: display, weight: 600, style: "normal" }] },
  );
}
