package za.vula.api.campus;

import java.text.Normalizer;
import java.util.List;
import java.util.Locale;
import za.vula.api.common.ApiException;

/** Pure rules for societies and ambassadors. The services enforce them on every call. */
public final class CampusRules {
	private CampusRules() {}

	public static final int MAX_PENDING_PER_STUDENT = 1;
	public static final List<String> SOCIETY_ACTIONS = List.of("approve", "reject", "suspend", "restore");

	public static String societyName(String raw) {
		String n = raw == null ? "" : raw.trim().replaceAll("\\s+", " ");
		if (n.length() < 3 || n.length() > 80) throw ApiException.bad("Society names are 3 to 80 characters");
		if (!n.matches(".*\\p{L}.*")) throw ApiException.bad("Society names need letters");
		return n;
	}

	public static String about(String raw) {
		String a = raw == null ? "" : raw.trim();
		if (a.length() > 500) throw ApiException.bad("Keep the description under 500 characters");
		return a.isEmpty() ? null : a;
	}

	public static String slug(String campus, String name) {
		String full = name.toLowerCase(Locale.ROOT).startsWith(campus.toLowerCase(Locale.ROOT) + " ") ? name : campus + "-" + name;
		String base = Normalizer.normalize(full, Normalizer.Form.NFD).replaceAll("\\p{M}", "")
				.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]+", "-").replaceAll("(^-|-$)", "");
		return base.length() > 100 ? base.substring(0, 100) : base;
	}

	/** Only a verified student can start or join a society, and only on their own campus. */
	public static void requireStudent(boolean verified, String userCampus, String societyCampus) {
		if (!verified || userCampus == null || userCampus.isBlank()) {
			throw ApiException.forbidden("Verify your student email first");
		}
		if (societyCampus != null && !societyCampus.equalsIgnoreCase(userCampus)) {
			throw ApiException.forbidden("You can only join societies on your own campus");
		}
	}

	/** Moves an admin may make on a society. A reason is required to reject or suspend. */
	public static String next(String status, String action) {
		String s = status == null ? "" : status;
		String a = action == null ? "" : action.toLowerCase(Locale.ROOT);
		String to = switch (a) {
			case "approve" -> "pending".equals(s) ? "approved" : null;
			case "reject" -> "pending".equals(s) ? "rejected" : null;
			case "suspend" -> "approved".equals(s) ? "suspended" : null;
			case "restore" -> "suspended".equals(s) ? "approved" : null;
			default -> throw ApiException.bad("Unknown action");
		};
		if (to == null) throw ApiException.conflict("Can't " + a + " a society that is " + s);
		return to;
	}

	public static boolean needsReason(String action) {
		return "reject".equals(action) || "suspend".equals(action);
	}

	public static String reason(String raw) {
		String r = raw == null ? "" : raw.trim();
		if (r.length() < 5) throw ApiException.bad("Give a reason the student can act on (at least 5 characters)");
		if (r.length() > 300) throw ApiException.bad("Keep the reason under 300 characters");
		return r;
	}

	public static String campus(String raw) {
		String c = raw == null ? "" : raw.trim();
		if (!UniversityDirectory.knownName(c)) {
			throw ApiException.bad("Choose a campus from the list: " + String.join(", ", UniversityDirectory.names()));
		}
		return UniversityDirectory.names().stream().filter(n -> n.equalsIgnoreCase(c)).findFirst().orElse(c);
	}

	public static String ambassadorStatus(String raw) {
		String s = raw == null ? "" : raw.trim().toLowerCase(Locale.ROOT);
		if (!s.equals("active") && !s.equals("paused")) throw ApiException.bad("Status must be active or paused");
		return s;
	}

}
