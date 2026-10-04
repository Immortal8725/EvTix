package za.vula.api.campus;

import java.time.Duration;

/**
 * A city notice uses the city a person already saved. It does not read a live location.
 */
public final class GeoNotice {
	public static final Duration WINDOW = Duration.ofHours(1);
	public static final int MAX_PER_WINDOW = 5;
	public static final String TEMPLATE_PREFIX = "city_notice:";

	private GeoNotice() {}

	public static boolean tracksCoordinates() {
		return false;
	}

	/** The only place signal we keep is the city string they typed. Coordinates are dropped. */
	public static String savedPlace(String city, String lat, String lng) {
		if (city == null) {
			return "";
		}
		return city.trim();
	}

	public static boolean matches(boolean optedIn, String userCity, boolean campusVerified, String userCampus,
			String affiliations, String eventCity, boolean campusOnly, String eventCampus, String eventActivity) {
		if (!optedIn || !ActivityMatch.sameCity(userCity, eventCity)) {
			return false;
		}
		if (!campusOnly) {
			return true;
		}
		if (!CampusAccess.visible(true, eventCampus, campusVerified, userCampus)) {
			return false;
		}
		if (eventActivity == null || eventActivity.isBlank() || !ActivityMatch.known(eventActivity)) {
			return true;
		}
		return ActivityMatch.matches(eventActivity, affiliations);
	}

	public static boolean allowSend(long sentInWindow, boolean alreadySentForThisEvent) {
		if (alreadySentForThisEvent) {
			return false;
		}
		return sentInWindow < MAX_PER_WINDOW;
	}

	/** One WhatsApp about this event, and only when that channel is already opted in. */
	public static boolean whatsAppForThisEvent(boolean cityOptIn, boolean whatsappOptIn) {
		return cityOptIn && WhatsAppPolicy.bookingConfirmation(whatsappOptIn) && !WhatsAppPolicy.nearbyBlast();
	}

	public static String message(String title, String city, String slug, boolean paid) {
		String name = title == null || title.isBlank() ? "Event" : title.trim();
		String place = city == null ? "" : city.trim();
		String path = slug == null || slug.isBlank() ? "/events" : "/events/" + slug.trim();
		return name + " in " + place + " is " + (paid ? "paid" : "free") + ". " + path;
	}

	public static String template(String eventId) {
		return TEMPLATE_PREFIX + eventId;
	}
}
