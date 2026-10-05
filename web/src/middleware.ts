import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

export async function middleware(req: NextRequest) {
  const match = req.nextUrl.pathname.match(/^\/embed\/([^/]+)/);
  if (!match) return NextResponse.next();
  const slug = decodeURIComponent(match[1]);
  const api = process.env.API_INTERNAL_URL || "http://127.0.0.1:18080";
  let ancestors = "'none'";
  let origins: string[] = [];
  try {
    const res = await fetch(`${api}/api/v1/embed/${encodeURIComponent(slug)}/policy`, { cache: "no-store" });
    if (res.ok) {
      const data = (await res.json()) as { frameAncestors?: string; origins?: string[] };
      if (data.frameAncestors) ancestors = data.frameAncestors;
      origins = data.origins || [];
    }
  } catch {
    ancestors = "'none'";
  }
  const dest = req.headers.get("sec-fetch-dest");
  const referer = req.headers.get("referer");
  if (dest === "iframe" && referer) {
    try {
      const parent = new URL(referer).origin;
      const selfOrigin = req.nextUrl.origin;
      const allowed = parent === selfOrigin || origins.some((origin) => origin === parent);
      if (!allowed) {
        return new NextResponse("This site is not allowed to embed this shop", {
          status: 403,
          headers: { "content-type": "text/plain; charset=utf-8", "content-security-policy": "frame-ancestors 'none'" },
        });
      }
    } catch {
      return new NextResponse("This site is not allowed to embed this shop", { status: 403 });
    }
  }
  const next = NextResponse.next();
  next.headers.set("Content-Security-Policy", `frame-ancestors ${ancestors}`);
  return next;
}

export const config = { matcher: ["/embed/:path*"] };
