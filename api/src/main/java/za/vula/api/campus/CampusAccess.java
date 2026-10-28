package za.vula.api.campus;

/** Campus-only events stay hidden unless the viewer is verified for that university. */
public final class CampusAccess {
	private CampusAccess() {}

	public static boolean visible(boolean campusOnly, String eventCampus, boolean viewerVerified, String viewerCampus) {
		if (!campusOnly) {
			return true;
		}
		if (!viewerVerified || viewerCampus == null || viewerCampus.isBlank()) {
			return false;
		}
		// Students only, any institution.
		if (eventCampus == null || eventCampus.isBlank()) return true;
		// Optionally limited to specific institutions (comma-separated).
		for (String c : eventCampus.split(",")) {
			if (c.trim().equalsIgnoreCase(viewerCampus.trim())) return true;
		}
		return false;
	}

	/** Verification never turns a buyer into another role. */
	public static String roleAfterVerify(String role) {
		if (role == null || role.isBlank() || "buyer".equalsIgnoreCase(role) || "student".equalsIgnoreCase(role)) {
			return "buyer";
		}
		return role;
	}
}
