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
		return belongsTo(eventCampus, viewerCampus);
	}

	/** Explicit campus scope never treats a missing or unrelated school as a match. */
	public static boolean belongsTo(String taggedCampuses, String campus) {
		if (taggedCampuses == null || campus == null || campus.isBlank()) return false;
		for (String tag : taggedCampuses.split(",")) {
			if (tag.trim().equalsIgnoreCase(campus.trim())) return true;
		}
		return false;
	}

	/** Campus discovery is separate from public browsing and must use one verified institution. */
	public static boolean allowsDiscovery(String requested, boolean verified, String viewerCampus) {
		return verified && viewerCampus != null && !viewerCampus.isBlank() && requested != null
				&& ("mine".equalsIgnoreCase(requested.trim()) || viewerCampus.trim().equalsIgnoreCase(requested.trim()));
	}

	/** Verification never turns a buyer into another role. */
	public static String roleAfterVerify(String role) {
		if (role == null || role.isBlank() || "buyer".equalsIgnoreCase(role) || "student".equalsIgnoreCase(role)) {
			return "buyer";
		}
		return role;
	}
}
