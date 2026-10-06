package za.vula.api.common;

import java.util.Locale;

/** Memory box: ticket-holder uploads only. No remote URLs, no face search, no public surnames. */
public final class MemoryRules {
	public static final int MAX_BYTES = 1_500_000;

	private MemoryRules() {}

	public static void rejectRemote(String imageUrl) {
		if (imageUrl != null && !imageUrl.isBlank()) {
			throw ApiException.bad("Upload a photo. Links are not accepted.");
		}
	}

	public static boolean minors(String ageRestriction) {
		if (ageRestriction == null || ageRestriction.isBlank()) {
			return true;
		}
		String age = ageRestriction.toLowerCase(Locale.ROOT);
		if (age.contains("all") || age.contains("family") || age.contains("under") || age.contains("minor")
				|| age.equals("none") || age.equals("u18") || age.contains("pg")) {
			return true;
		}
		return !(age.contains("18") || age.contains("21"));
	}

	public static String initialStatus(boolean minorsPresent) {
		return minorsPresent ? "pending" : "approved";
	}

	/** First name, a single initial, or nothing. Never a surname. */
	public static String publicLabel(String firstName) {
		if (firstName == null) {
			return "";
		}
		String name = firstName.trim();
		if (name.isEmpty()) {
			return "";
		}
		int space = name.indexOf(' ');
		if (space > 0) {
			name = name.substring(0, space);
		}
		if (name.length() == 1) {
			return name.toUpperCase(Locale.ROOT);
		}
		return name.substring(0, 1).toUpperCase(Locale.ROOT) + name.substring(1);
	}

	public static void requireConsent(boolean consent) {
		if (!consent) {
			throw ApiException.bad("Tick the consent box before the photo is saved");
		}
	}
}
