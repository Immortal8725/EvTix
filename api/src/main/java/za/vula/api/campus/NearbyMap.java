package za.vula.api.campus;

import java.util.ArrayList;
import java.util.List;

/**
 * Pins for the nearby map. A live position is only a session filter.
 * It is not stored and it does not send a notice.
 */
public final class NearbyMap {
	public static final double RADIUS_KM = 25;

	private NearbyMap() {}

	public static boolean keepsTrail() {
		return false;
	}

	public static boolean notifiesFromLivePosition() {
		return false;
	}

	public record Place(String slug, String title, String city, Double lat, Double lng, boolean campusOnly,
			String campus, String activity, boolean free) {}

	public static List<Place> pins(Double hereLat, Double hereLng, String savedCity, boolean verified,
			String viewerCampus, String affiliations, List<Place> events) {
		boolean here = hereLat != null && hereLng != null;
		List<Place> out = new ArrayList<>();
		if (events == null) {
			return out;
		}
		for (Place event : events) {
			if (event.lat() == null || event.lng() == null) {
				continue;
			}
			if (!show(event, verified, viewerCampus, affiliations)) {
				continue;
			}
			if (here) {
				if (km(hereLat, hereLng, event.lat(), event.lng()) <= RADIUS_KM) {
					out.add(event);
				}
			} else if (ActivityMatch.sameCity(savedCity, event.city())) {
				out.add(event);
			}
		}
		return out;
	}

	public static boolean show(Place event, boolean verified, String viewerCampus, String affiliations) {
		if (!CampusAccess.visible(event.campusOnly(), event.campus(), verified, viewerCampus)) {
			return false;
		}
		if (!event.campusOnly()) {
			return true;
		}
		if (event.activity() == null || event.activity().isBlank()) {
			return true;
		}
		return ActivityMatch.matches(event.activity(), affiliations);
	}

	public static double[] cityCenter(String city) {
		if (city == null) {
			return new double[] { -26.2041, 28.0473 };
		}
		return switch (city.trim().toLowerCase()) {
			case "cape town" -> new double[] { -33.9249, 18.4241 };
			case "durban" -> new double[] { -29.8587, 31.0218 };
			case "soweto" -> new double[] { -26.2678, 27.8585 };
			case "pretoria" -> new double[] { -25.7479, 28.2293 };
			case "lagos" -> new double[] { 6.5244, 3.3792 };
			case "nairobi" -> new double[] { -1.2921, 36.8219 };
			case "alexandra" -> new double[] { -26.1036, 28.0969 };
			default -> new double[] { -26.2041, 28.0473 };
		};
	}

	static double km(double lat1, double lng1, double lat2, double lng2) {
		double r = 6371.0;
		double dLat = Math.toRadians(lat2 - lat1);
		double dLng = Math.toRadians(lng2 - lng1);
		double a = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(Math.toRadians(lat1))
				* Math.cos(Math.toRadians(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
		return 2 * r * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
	}
}
