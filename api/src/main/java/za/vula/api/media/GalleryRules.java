package za.vula.api.media;

import java.time.OffsetDateTime;
import java.util.Set;
import za.vula.api.common.ApiException;

/** Who may add to an event's official photo gallery, and when. */
public final class GalleryRules {
	public static final int MAX_PHOTOS = 300;
	public static final Set<String> SHOOTER_SKILLS = Set.of("photographer", "videographer", "camera");

	private GalleryRules() {}

	/** Organiser of the event, an admin, or crew booked on this event whose booking or skills are photo/video. */
	public static boolean canUpload(boolean organiserOrAdmin, boolean bookedShooter) {
		return organiserOrAdmin || bookedShooter;
	}

	public static boolean isShooter(String bookingRole, String crewRoles) {
		if (bookingRole != null && SHOOTER_SKILLS.contains(bookingRole.trim().toLowerCase())) return true;
		if (crewRoles == null) return false;
		for (String r : crewRoles.split(",")) {
			if (SHOOTER_SKILLS.contains(r.trim().toLowerCase())) return true;
		}
		return false;
	}

	/** The gallery opens when the event starts (photographers shoot during it) and stays open afterwards. */
	public static void requireOpen(OffsetDateTime start, OffsetDateTime now) {
		if (start == null || now.isBefore(start)) throw ApiException.bad("The gallery opens when the event starts");
	}

	public static void requireRoom(long count) {
		if (count >= MAX_PHOTOS) throw ApiException.bad("This gallery is full (" + MAX_PHOTOS + " photos)");
	}

	public static String caption(String raw) {
		if (raw == null) return "";
		String c = raw.strip();
		if (c.length() > 160) throw ApiException.bad("Captions are up to 160 characters");
		return c;
	}

	/** Keys are built by the server only; reject anything else on the public media route. */
	public static boolean safeKey(String key) {
		if (key == null) return false;
		return key.matches("(banner|gallery|portfolio|post)/[0-9a-f-]{36}(/[0-9a-f-]{36})?(_t)?\\.jpg")
				|| key.matches("posts/video/[0-9a-f-]{36}/[0-9a-f-]{36}\\.(mp4|mov|webm)");
	}

	/** Pasted banner links stay supported: https, or our own media route (http only in local dev). Blank clears it. */
	public static String bannerLink(String raw) {
		if (raw == null || raw.isBlank()) return null;
		String u = raw.trim();
		if (u.matches("(?i)https://[^\\s@<>\"]{4,690}") || u.matches("(?i)(https://[^\\s@/]+|http://(localhost|127\\.0\\.0\\.1|10\\.0\\.2\\.2)(:\\d+)?)?/api/v1/media/[\\w/.-]{10,200}")) return u;
		throw ApiException.bad("Use a full https:// link for the banner");
	}

	private static final java.util.regex.Pattern BANNER_KEY =
			java.util.regex.Pattern.compile("(banner/[0-9a-fA-F-]{36})\\.jpg(?:\\?.*)?$");

	/** The storage key of a poster we host, or null for an outside link (never deleted by us). */
	public static String bannerKey(String url) {
		if (url == null) return null;
		var m = BANNER_KEY.matcher(url.trim());
		return m.find() ? m.group(1) + ".jpg" : null;
	}

	public static String bannerThumbKey(String key) {
		return key == null ? null : key.replaceFirst("\\.jpg$", "_t.jpg");
	}
}
