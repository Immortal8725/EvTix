import { adsTxt, adsenseClient } from "@/lib/adsense";

export const dynamic = "force-static";

export function GET() {
  return new Response(adsTxt(adsenseClient(process.env.NEXT_PUBLIC_ADSENSE_CLIENT)), {
    headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=3600" },
  });
}
