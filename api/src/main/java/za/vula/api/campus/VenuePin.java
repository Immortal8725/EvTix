package za.vula.api.campus;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** One venue point for an event. A new pin replaces the old one. */
public final class VenuePin {
	private static final Pattern AT = Pattern.compile("@(-?\\d+(?:\\.\\d+)?),\\s*(-?\\d+(?:\\.\\d+)?)");
	private static final Pattern QUERY = Pattern.compile("[?&]q=(-?\\d+(?:\\.\\d+)?),\\s*(-?\\d+(?:\\.\\d+)?)");

	private VenuePin() {}

	public static boolean keepsHistory() {
		return false;
	}

	public static double[] place(double lat, double lng) {
		if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
			throw new IllegalArgumentException("Pin is out of range");
		}
		return new double[] { lat, lng };
	}

	/** The previous point is dropped. Nothing appends a trail. */
	public static double[] replace(double[] previous, double lat, double lng) {
		return place(lat, lng);
	}

	/** A Google place link that already contains a point. A typed street address does not invent one. */
	public static double[] fromPlace(String text) {
		if (text == null || text.isBlank()) {
			return null;
		}
		Matcher at = AT.matcher(text);
		if (at.find()) {
			return place(Double.parseDouble(at.group(1)), Double.parseDouble(at.group(2)));
		}
		Matcher query = QUERY.matcher(text);
		if (query.find()) {
			return place(Double.parseDouble(query.group(1)), Double.parseDouble(query.group(2)));
		}
		return null;
	}
}
