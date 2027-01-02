import { fetchEvents, fetchEventsGeo } from "./server";
import { toDiscoveryEvent, type DiscoveryEvent } from "./public-discovery";
import { DEFAULT_RADIUS_KM } from "./explore-interest";
import type { IpLocation } from "./geo-ip";

/** Same anonymous, unpaginated, published SA catalogue as home; no viewer or restricted data. */
export async function fetchPublicDiscovery(): Promise<DiscoveryEvent[] | null> {
  try {
    return (await fetchEvents()).map(toDiscoveryEvent);
  } catch {
    return null;
  }
}

/** Server-side geofenced discovery for a visitor's IP city (40 km default), with nearby-city fallback. */
export async function fetchPublicDiscoveryGeo(
  ipLoc: IpLocation | null,
): Promise<{ events: DiscoveryEvent[]; nearbyEvents: DiscoveryEvent[] } | null> {
  try {
    if (!ipLoc) {
      const all = await fetchEvents();
      return { events: all.map(toDiscoveryEvent), nearbyEvents: [] };
    }
    const res = await fetchEventsGeo({
      lat: ipLoc.lat,
      lng: ipLoc.lng,
      radiusKm: DEFAULT_RADIUS_KM,
      city: ipLoc.city,
      includeNearby: true,
    });
    return {
      events: res.events.map(toDiscoveryEvent),
      nearbyEvents: res.nearbyEvents.map(toDiscoveryEvent),
    };
  } catch {
    return null;
  }
}
