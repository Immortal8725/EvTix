package za.vula.api.campus;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

public final class ActivityMatch {
	public static final List<String> ACTIVITIES = List.of("soccer", "drama", "singing", "dance", "debate", "choir");

	private ActivityMatch() {}

	public static boolean known(String activity) {
		if (activity == null) {
			return false;
		}
		return ACTIVITIES.contains(activity.trim().toLowerCase(Locale.ROOT));
	}

	public static String normalize(String raw) {
		if (raw == null) {
			return "";
		}
		List<String> kept = new ArrayList<>();
		for (String part : raw.split(",")) {
			String activity = part.trim().toLowerCase(Locale.ROOT);
			if (known(activity) && !kept.contains(activity)) {
				kept.add(activity);
			}
		}
		return String.join(",", kept);
	}

	public static boolean matches(String eventActivity, String affiliations) {
		if (!known(eventActivity) || affiliations == null || affiliations.isBlank()) {
			return false;
		}
		String wanted = eventActivity.trim().toLowerCase(Locale.ROOT);
		for (String part : affiliations.split(",")) {
			if (wanted.equals(part.trim().toLowerCase(Locale.ROOT))) {
				return true;
			}
		}
		return false;
	}

	public static boolean sameCity(String left, String right) {
		if (left == null || right == null) {
			return false;
		}
		String a = left.trim();
		String b = right.trim();
		return !a.isEmpty() && a.equalsIgnoreCase(b);
	}
}
