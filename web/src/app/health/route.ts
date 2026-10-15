// Uptime-monitor endpoint for the website. 200 means the web app is serving; it also reports whether the API answers.
export const dynamic = "force-dynamic";

export async function GET() {
  const api = (process.env.API_INTERNAL_URL || "http://127.0.0.1:18080").replace(/\/$/, "");
  let apiUp = false;
  try {
    const r = await fetch(`${api}/health`, { cache: "no-store", signal: AbortSignal.timeout(4000) });
    apiUp = r.ok;
  } catch {
    apiUp = false;
  }
  return Response.json({ status: "ok", service: "azantix-web", api: apiUp ? "up" : "down" }, { headers: { "Cache-Control": "no-store" } });
}
