import { fetchEvents } from "./server";
import type { DiscoveryEvent } from "./public-discovery";

/** Same anonymous, unpaginated, published SA catalogue as home; no viewer or restricted data. */
export async function fetchPublicDiscovery(): Promise<DiscoveryEvent[] | null> {
  try {
    return (await fetchEvents()).map((e) => {
      const prices = (e.ticketTypes || []).filter((t) => !t.soldOut).map((t) => Number(t.price)).filter(Number.isFinite);
      return {
        id: e.id, slug: e.slug, title: e.title, startDateTime: e.startDateTime,
        city: e.city, venueName: e.venueName, venueAddress: e.venueAddress,
        listingType: e.listingType, repeatRule: e.repeatRule ?? null, activity: e.activity ?? null, currency: e.currency, category: e.category, organiserName: e.organizer?.businessName, bannerImageUrl: e.bannerImageUrl,
        interestedCount: e.interestedCount, fromPrice: prices.length ? Math.min(...prices) : null,
        lat: e.lat, lng: e.lng,
        averageRating: e.averageRating ?? null, ratingCount: e.ratingCount ?? null,
      };
    });
  } catch {
    return null;
  }
}
