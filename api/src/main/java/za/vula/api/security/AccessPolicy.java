package za.vula.api.security;

import java.util.Locale;
import java.util.UUID;
import za.vula.api.common.ApiException;

/**
 * Server-side role rules for admin, gate, and organiser actions.
 * Hiding a link is not a check.
 */
public final class AccessPolicy {
	private AccessPolicy() {}

	public static boolean isAdmin(String role) {
		return "admin".equalsIgnoreCase(role);
	}

	public static boolean isOrganiser(String role) {
		if (role == null) {
			return false;
		}
		String r = role.toLowerCase(Locale.ROOT);
		return "organizer".equals(r) || "organiser".equals(r) || isAdmin(role);
	}

	public static boolean isGateStaff(String role) {
		if (role == null) {
			return false;
		}
		return switch (role.toLowerCase(Locale.ROOT)) {
			case "staff", "scanner", "supervisor" -> true;
			default -> false;
		};
	}

	public static void requireAdmin(AuthUser user) {
		if (user == null || !isAdmin(user.role())) {
			throw ApiException.forbidden("Admin only");
		}
	}

	public static void requireOrganiser(AuthUser user) {
		if (user == null || !isOrganiser(user.role())) {
			throw ApiException.forbidden("Organiser only");
		}
	}

	public static void requireGateStaff(AuthUser user) {
		if (user == null || !isGateStaff(user.role())) {
			throw ApiException.forbidden("Only gate staff can scan tickets");
		}
	}

	public static void requireScanCache(AuthUser user, UUID eventId) {
		requireGateStaff(user);
		if (eventId == null || user.eventId() == null || !user.eventId().equals(eventId)) {
			throw ApiException.forbidden("Scan cache is only for your gate");
		}
	}
}
