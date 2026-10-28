package za.vula.api.applications;

import java.util.Map;
import za.vula.api.common.ApiException;

/** Pure rules for the applicant status page. No database; unit-tested. */
public final class ApplicationRules {
	public static final String PENDING = "pending";
	public static final String APPROVED = "approved";
	public static final String DECLINED = "declined";

	private static final Map<String, String> LABELS = Map.of("organizer", "Organiser", "crew", "Crew", "vendor", "Vendor",
			"staff", "Gate staff", "scanner", "Scanner", "supervisor", "Door supervisor", "admin", "Admin", "super_admin",
			"Super admin");

	private ApplicationRules() {}

	public static String label(String role) {
		return LABELS.getOrDefault(role, role);
	}

	/** Organiser rows say pending_review/rejected; role requests say pending/declined. One vocabulary out. */
	public static String normalise(String status) {
		if (status == null) return PENDING;
		return switch (status) {
			case "approved", "active", "granted" -> APPROVED;
			case "rejected", "declined", "suspended" -> DECLINED;
			default -> PENDING;
		};
	}

	/**
	 * An organiser application has two parts: the business review (organizers row) and the role request.
	 * Declined if either was declined; approved only when both are through (or the role is already held).
	 */
	public static String organiserStatus(String businessStatus, String roleRequestStatus, boolean holdsRole) {
		String b = normalise(businessStatus);
		String r = holdsRole ? APPROVED : roleRequestStatus == null ? PENDING : normalise(roleRequestStatus);
		if (DECLINED.equals(b) || DECLINED.equals(r)) return DECLINED;
		if (APPROVED.equals(b) && APPROVED.equals(r)) return APPROVED;
		return PENDING;
	}

	public static String nextStep(String role, String status) {
		if (DECLINED.equals(status)) {
			return "organizer".equals(role) ? "Fix what the reason says, then send your application again."
					: "You can ask again once you have sorted out the reason above.";
		}
		if (APPROVED.equals(status)) {
			return switch (role) {
				case "organizer" -> "Switch to Organiser to create your first event.";
				case "crew" -> "Switch to Crew and fill in your profile so organisers can find you.";
				case "vendor" -> "Switch to Vendor to quote on event briefs.";
				default -> "Switch to " + label(role) + " from the role menu.";
			};
		}
		return "organizer".equals(role) ? "We check your business and bank details, usually within two working days."
				: "A super admin reviews every request, usually within two working days.";
	}

	/** Only declined applications can be sent again. */
	public static boolean canReapply(String status) {
		return DECLINED.equals(status);
	}

	/** A decline must carry a reason the applicant can act on. */
	public static String declineReason(String raw) {
		String r = raw == null ? "" : raw.trim();
		if (r.length() < 5) throw ApiException.bad("Give the applicant a reason (at least 5 characters)");
		if (r.length() > 300) throw ApiException.bad("Keep the reason under 300 characters");
		return r;
	}

	/** What an approve/decline click should do, given what is already stored. */
	public enum Decision { APPLY, ALREADY_DONE }

	/**
	 * Organiser business review. Approving an already approved organiser is a no-op success (double clicks,
	 * retries), never an error. Declining an approved organiser is not done here (suspend instead).
	 */
	public static Decision organiserReview(String currentStatus, boolean approve) {
		String c = normalise(currentStatus);
		if (approve && APPROVED.equals(c)) return Decision.ALREADY_DONE;
		if (!approve && DECLINED.equals(c) && "rejected".equals(currentStatus)) return Decision.ALREADY_DONE;
		if ("pending_review".equals(currentStatus) || "rejected".equals(currentStatus)) return Decision.APPLY;
		throw ApiException.bad("Only pending applications can be reviewed here (status: " + currentStatus + ")");
	}

	/** Role request decision. Re-approving an approved request is a no-op success; flipping a decision is a conflict. */
	public static Decision roleRequest(String currentStatus, boolean approve) {
		if ("pending".equals(currentStatus)) return Decision.APPLY;
		if (approve && "approved".equals(currentStatus)) return Decision.ALREADY_DONE;
		if (!approve && "declined".equals(currentStatus)) return Decision.ALREADY_DONE;
		throw ApiException.conflict("That request was already " + currentStatus);
	}
}
