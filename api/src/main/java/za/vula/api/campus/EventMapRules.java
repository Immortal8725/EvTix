package za.vula.api.campus;

import java.math.BigDecimal;
import java.time.OffsetDateTime;

/**
 * Rules for the all-locations map. An event is placed one of three ways:
 * exact (an organiser pin or a geocoded venue point), city (the city centre, for the heat layer only) or unmapped
 * (no point and an unknown city, so it stays off the map and is counted).
 * Nothing here invents a coordinate for a venue.
 */
public final class EventMapRules {
	public static final String EXACT = "exact";
	public static final String CITY = "city";
	public static final String UNMAPPED = "unmapped";

	private EventMapRules() {}

	/** Rough box around South Africa, Lesotho and Eswatini. A point outside it is not trusted for a ZA event. */
	public static boolean insideSouthAfrica(double lat, double lng) {
		return lat >= -35.2 && lat <= -21.9 && lng >= 16.3 && lng <= 33.1;
	}

	public record Placement(String precision, Double lat, Double lng) {
		public boolean onMap() {
			return !UNMAPPED.equals(precision);
		}
	}

	public static Placement place(BigDecimal lat, BigDecimal lng, String city, String country) {
		boolean za = country == null || country.isBlank() || "ZA".equalsIgnoreCase(country);
		if (lat != null && lng != null) {
			double a = lat.doubleValue();
			double b = lng.doubleValue();
			boolean valid = Math.abs(a) <= 90 && Math.abs(b) <= 180 && !(a == 0 && b == 0);
			if (valid && (!za || insideSouthAfrica(a, b))) {
				return new Placement(EXACT, a, b);
			}
		}
		if (za) {
			double[] c = CityCentroids.lookup(city);
			if (c != null) {
				return new Placement(CITY, c[0], c[1]);
			}
		}
		return new Placement(UNMAPPED, null, null);
	}

	/** Still on, or yet to start. A multi-day event stays on until its end. */
	public static boolean upcoming(OffsetDateTime start, OffsetDateTime end, OffsetDateTime now) {
		OffsetDateTime last = end != null ? end : start;
		return last != null && !last.isBefore(now);
	}
}
