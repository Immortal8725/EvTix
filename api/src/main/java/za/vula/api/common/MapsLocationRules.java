package za.vula.api.common;

import java.net.URI;
import java.util.Locale;
import java.util.Set;

/**
 * GPS pin and Google Maps link checks shared by Shops/Services/Restaurants, RSVP gatherings and Events.
 * Mirrors the web helper in web/src/lib/maps.ts. No Google API key is involved.
 */
public final class MapsLocationRules {
	private static final Set<String> MAPS_HOSTS = Set.of("maps.google.com", "maps.app.goo.gl", "g.page");
	public static final int MAX_URL = 2000;

	private MapsLocationRules() {}

	/** A validated optional location. All three may be null. */
	public record Location(Double latitude, Double longitude, String mapsUrl) {
		public boolean isEmpty() {
			return latitude == null && longitude == null && mapsUrl == null;
		}
	}

	public static boolean validPoint(Double lat, Double lng) {
		return lat != null && lng != null && Double.isFinite(lat) && Double.isFinite(lng)
				&& lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;
	}

	/** Both-or-neither, and in range. */
	public static void checkPoint(Double lat, Double lng) {
		if (lat == null && lng == null) {
			return;
		}
		if (lat == null || lng == null) {
			throw ApiException.bad("Add both the latitude and the longitude for the pin, or leave both empty.");
		}
		if (!validPoint(lat, lng)) {
			throw ApiException.bad("That pin is out of range. Latitude must be between -90 and 90, longitude between -180 and 180.");
		}
	}

	/** Returns the trimmed link if it is a safe https:// Google Maps URL; blank becomes null; anything else is a 400. */
	public static String cleanMapsUrl(String url) {
		if (url == null || url.isBlank()) {
			return null;
		}
		String raw = url.trim();
		if (raw.length() > MAX_URL || raw.chars().anyMatch(c -> Character.isWhitespace(c) || c == '<' || c == '>' || c == '"' || c == '\'' || c == '`')) {
			throw ApiException.bad("Please paste a Google Maps link that starts with https://.");
		}
		URI u;
		try {
			u = URI.create(raw);
		} catch (IllegalArgumentException ex) {
			throw ApiException.bad("Please paste a Google Maps link that starts with https://.");
		}
		String scheme = u.getScheme() == null ? "" : u.getScheme().toLowerCase(Locale.ROOT);
		String host = u.getHost() == null ? "" : u.getHost().toLowerCase(Locale.ROOT);
		String path = u.getRawPath() == null ? "" : u.getRawPath();
		boolean ok = "https".equals(scheme) && u.getRawUserInfo() == null && (MAPS_HOSTS.contains(host)
				|| ((host.equals("www.google.com") || host.equals("google.com")) && (path.equals("/maps") || path.startsWith("/maps/")))
				|| (host.equals("goo.gl") && (path.equals("/maps") || path.startsWith("/maps/"))));
		if (!ok) {
			throw ApiException.bad("Please paste a Google Maps link, for example https://maps.app.goo.gl/…");
		}
		return raw;
	}

	public static Double num(Object v) {
		if (v == null) {
			return null;
		}
		if (v instanceof Number n) {
			return n.doubleValue();
		}
		String s = v.toString().trim();
		if (s.isEmpty()) {
			return null;
		}
		try {
			return Double.parseDouble(s);
		} catch (NumberFormatException ex) {
			throw ApiException.bad("The pin coordinates must be numbers.");
		}
	}

	public static Location check(Double lat, Double lng, String mapsUrl) {
		checkPoint(lat, lng);
		return new Location(lat, lng, cleanMapsUrl(mapsUrl));
	}
}
