package za.vula.api.common;

import java.math.BigDecimal;

/** Distance filtering for events near a point. Bounding box first (cheap), then haversine. */
public final class GeoRadius {
	public static final double MAX_KM = 200;
	private static final double EARTH_KM = 6371.0088;

	private GeoRadius() {}

	public record Box(double minLat, double maxLat, double minLng, double maxLng) {
		public boolean contains(double lat, double lng) {
			return lat >= minLat && lat <= maxLat && lng >= minLng && lng <= maxLng;
		}
	}

	/** Clamp the radius to 0.5..200 km so a phone cannot ask for the whole country in one go. */
	public static double clampKm(Double km) {
		if (km == null || km.isNaN()) return 25;
		return Math.max(0.5, Math.min(MAX_KM, km));
	}

	public static boolean validPoint(Double lat, Double lng) {
		return lat != null && lng != null && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
	}

	public static Box box(double lat, double lng, double km) {
		double dLat = Math.toDegrees(km / EARTH_KM);
		double dLng = Math.toDegrees(km / (EARTH_KM * Math.max(0.01, Math.cos(Math.toRadians(lat)))));
		return new Box(lat - dLat, lat + dLat, lng - dLng, lng + dLng);
	}

	public static double km(double lat1, double lng1, double lat2, double lng2) {
		double p1 = Math.toRadians(lat1), p2 = Math.toRadians(lat2);
		double dp = p2 - p1, dl = Math.toRadians(lng2 - lng1);
		double a = Math.sin(dp / 2) * Math.sin(dp / 2) + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) * Math.sin(dl / 2);
		return 2 * EARTH_KM * Math.asin(Math.min(1, Math.sqrt(a)));
	}

	/** Distance in km rounded to 0.1, or null when the event has no coordinates or is outside the radius. */
	public static Double within(BigDecimal lat, BigDecimal lng, double cLat, double cLng, double km, Box box) {
		if (lat == null || lng == null) return null;
		double a = lat.doubleValue(), b = lng.doubleValue();
		if (!box.contains(a, b)) return null;
		double d = km(cLat, cLng, a, b);
		return d <= km ? Math.round(d * 10) / 10.0 : null;
	}
}
