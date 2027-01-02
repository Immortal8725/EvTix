package za.vula.api.common;

import java.math.BigDecimal;
import za.vula.api.campus.CityCentroids;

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

	/**
	 * Distance in km when inside the radius. Uses the event's own coordinates when present; events without
	 * coordinates fall back to their South African city centre, or an exact city-name match against targetCity.
	 */
	public static Double withinOrCity(BigDecimal lat, BigDecimal lng, String eventCity, double cLat, double cLng,
			double km, Box box, String targetCity) {
		if (lat != null && lng != null) {
			return within(lat, lng, cLat, cLng, km, box);
		}
		double[] centroid = CityCentroids.lookup(eventCity);
		if (centroid != null) {
			return within(BigDecimal.valueOf(centroid[0]), BigDecimal.valueOf(centroid[1]), cLat, cLng, km, box);
		}
		if (targetCity != null && !targetCity.isBlank() && eventCity != null && !eventCity.isBlank()) {
			if (CityCentroids.key(eventCity).equals(CityCentroids.key(targetCity))) {
				return 0.0;
			}
		}
		return null;
	}

	/**
	 * Distance in km rounded to 0.1 regardless of radius, using exact coordinates first and falling back to the
	 * event's city centre when unpinned. Returns null when neither coordinates nor a known city exist.
	 */
	public static Double distanceOrCity(BigDecimal lat, BigDecimal lng, String eventCity, double cLat, double cLng) {
		if (lat != null && lng != null) {
			return Math.round(km(cLat, cLng, lat.doubleValue(), lng.doubleValue()) * 10) / 10.0;
		}
		double[] centroid = CityCentroids.lookup(eventCity);
		if (centroid != null) {
			return Math.round(km(cLat, cLng, centroid[0], centroid[1]) * 10) / 10.0;
		}
		return null;
	}
}
