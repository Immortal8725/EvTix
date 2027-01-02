/**
 * Server-side Vercel IP geolocation helper.
 * Reads Vercel's edge headers (x-vercel-ip-city / latitude / longitude), snaps to the nearest
 * known South African city, and rounds coordinates to ~2 decimal places (POPIA).
 */

import { canonicalCity, cityPoint, nearestCity, roundCoord } from "./explore-interest";

export type IpLocation = {
  city: string;
  lat: number;
  lng: number;
  source: "ip";
};

function decodeCityHeader(raw: string | null): string {
  if (!raw) return "";
  try {
    return decodeURIComponent(raw).trim();
  } catch {
    return raw.trim();
  }
}

export function detectIpLocation(headers: { get(name: string): string | null }): IpLocation | null {
  const rawCity = decodeCityHeader(headers.get("x-vercel-ip-city"));
  if (rawCity) {
    const matched = canonicalCity(rawCity);
    if (matched) {
      const pt = cityPoint(matched);
      if (pt) {
        return { city: matched, lat: roundCoord(pt.lat), lng: roundCoord(pt.lng), source: "ip" };
      }
    }
  }

  const latStr = headers.get("x-vercel-ip-latitude");
  const lngStr = headers.get("x-vercel-ip-longitude");
  if (latStr != null && lngStr != null) {
    const lat = Number(latStr);
    const lng = Number(lngStr);
    if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
      const city = nearestCity({ lat, lng });
      const pt = cityPoint(city) ?? { lat, lng };
      return { city, lat: roundCoord(pt.lat), lng: roundCoord(pt.lng), source: "ip" };
    }
  }

  return null;
}
