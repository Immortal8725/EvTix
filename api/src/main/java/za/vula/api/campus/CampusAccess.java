package za.vula.api.campus;

/** Campus-only events stay hidden unless the viewer is verified for that university. */
public final class CampusAccess {
	private CampusAccess() {}

	public static boolean visible(boolean campusOnly, String eventCampus, boolean viewerVerified, String viewerCampus) {
		if (!campusOnly) {
			return true;
		}
		if (!viewerVerified || eventCampus == null || eventCampus.isBlank() || viewerCampus == null || viewerCampus.isBlank()) {
			return false;
		}
		return eventCampus.equalsIgnoreCase(viewerCampus.trim());
	}

	/** Verification never turns a buyer into another role. */
	public static String roleAfterVerify(String role) {
		if (role == null || role.isBlank() || "buyer".equalsIgnoreCase(role) || "student".equalsIgnoreCase(role)) {
			return "buyer";
		}
		return role;
	}
}
