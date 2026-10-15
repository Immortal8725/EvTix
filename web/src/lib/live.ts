/**
 * Where the live-gate WebSocket hub lives. Set NEXT_PUBLIC_LIVE_URL at build time
 * (https://live.example.co.za, wss://…, or a path such as /live-hub served by the same host).
 * When it is not set, pages fall back to polling the API and open no socket.
 */
export function liveSocketUrl(path: string, configured = process.env.NEXT_PUBLIC_LIVE_URL, origin?: string): string | null {
  const base = (configured || "").trim().replace(/\/+$/, "");
  if (!base) return null;
  const clean = path.startsWith("/") ? path : `/${path}`;
  if (base.startsWith("/")) {
    const here = origin ?? (typeof window !== "undefined" ? window.location.origin : "");
    if (!here) return null;
    return `${here.replace(/^http/, "ws")}${base}${clean}`;
  }
  if (/^wss?:\/\//.test(base)) return `${base}${clean}`;
  if (/^https?:\/\//.test(base)) return `${base.replace(/^http/, "ws")}${clean}`;
  return null;
}
