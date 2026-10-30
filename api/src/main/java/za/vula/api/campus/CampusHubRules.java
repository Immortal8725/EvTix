package za.vula.api.campus;

import java.math.BigDecimal;
import java.util.Locale;
import java.util.Optional;

/** Pure rules for the per-university campus hub. */
public final class CampusHubRules {
	private CampusHubRules() {
	}

	/** Matches a URL slug like "wits" or "stellenbosch" to the directory name, case-insensitively. */
	public static Optional<String> campus(String slug) {
		if (slug == null) return Optional.empty();
		String s = slug.trim().toLowerCase(Locale.ROOT);
		return UniversityDirectory.names().stream().filter(n -> n.toLowerCase(Locale.ROOT).equals(s)).findFirst();
	}

	public static boolean faith(String category, String title) {
		String t = ((category == null ? "" : category) + " " + (title == null ? "" : title)).toLowerCase(Locale.ROOT);
		return t.matches(".*\\b(church|gospel|worship|faith|prayer|praise|bible|fellowship|ministry)\\b.*");
	}

	public static boolean free(BigDecimal minPrice) {
		return minPrice == null || minPrice.signum() == 0;
	}

	public static String attendanceLink(String eventId) {
		return "/checkin/" + eventId;
	}
}
