// IndexNow key file. The API pings IndexNow with keyLocation=<site>/indexnow-key.txt.
// Set the same INDEXNOW_KEY on Vercel and Render; with it unset this returns 404 and the API sends nothing.
export const dynamic = "force-dynamic";

export function GET() {
  const key = (process.env.INDEXNOW_KEY || "").trim();
  if (!/^[A-Za-z0-9-]{8,128}$/.test(key)) return new Response("Not found", { status: 404 });
  return new Response(key, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=3600" } });
}
