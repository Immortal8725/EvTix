package za.vula.api.shop;

import za.vula.api.campus.CityCentroids;
import za.vula.api.common.GeoRadius;

/**
 * City-level location rules for social posts (POPIA: city name only, never precise coordinates).
 * Resolution order: explicit city -> tagged venue -> linked event -> linked shop -> author's profile city.
 */
public final class SocialPostLocationRules {
	public record ResolvedCity(String city, String source) {}

	private SocialPostLocationRules() {}

	public static String normaliseCity(String raw) {
		if (raw == null) return "";
		String trimmed = raw.trim();
		if (trimmed.isEmpty()) return "";
		String key = CityCentroids.key(trimmed);
		String out = CityCentroids.lookup(key) != null ? CityCentroids.label(key) : trimmed;
		return out.length() > 80 ? out.substring(0, 80) : out;
	}

	public static ResolvedCity resolveCity(
			String explicitCity,
			String taggedVenueCity,
			String linkedEventCity,
			String shopCity,
			String authorProfileCity) {
		String c;
		if (!(c = normaliseCity(explicitCity)).isEmpty()) return new ResolvedCity(c, "manual");
		if (!(c = normaliseCity(taggedVenueCity)).isEmpty()) return new ResolvedCity(c, "venue");
		if (!(c = normaliseCity(linkedEventCity)).isEmpty()) return new ResolvedCity(c, "event");
		if (!(c = normaliseCity(shopCity)).isEmpty()) return new ResolvedCity(c, "shop");
		if (!(c = normaliseCity(authorProfileCity)).isEmpty()) return new ResolvedCity(c, "profile");
		return new ResolvedCity("", null);
	}

	/** True when a post's city falls within the requested radius of (cLat, cLng), using city centroids or exact city match. */
	public static boolean withinRadius(String postCity, double cLat, double cLng, double radiusKm, String targetCity) {
		if (postCity == null || postCity.isBlank()) return false;
		double km = GeoRadius.clampKm(radiusKm);
		var box = GeoRadius.box(cLat, cLng, km);
		return GeoRadius.withinOrCity(null, null, postCity, cLat, cLng, km, box, targetCity) != null;
	}
}
