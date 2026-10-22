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

	public static final String ADMIN = "admin";
	public static final String SUPER_ADMIN = "super_admin";

	/** Admin or super admin. Super admin sits above admin and can do everything an admin can. */
	public static boolean isAdmin(String role) {
		return ADMIN.equalsIgnoreCase(role) || isSuperAdmin(role);
	}

	public static boolean isSuperAdmin(String role) {
		return SUPER_ADMIN.equalsIgnoreCase(role);
	}

	public static boolean allows(String role, StaffPermission permission) {
		if (permission == null) {
			return false;
		}
		return permission.superAdminOnly() ? isSuperAdmin(role) : isAdmin(role);
	}

	public static void require(AuthUser user, StaffPermission permission) {
		if (user == null || !allows(user.role(), permission)) {
			throw ApiException.forbidden(permission.superAdminOnly() ? "Super admin only" : "Admin only");
		}
	}

	public static void requireSuperAdmin(AuthUser user) {
		if (user == null || !isSuperAdmin(user.role())) {
			throw ApiException.forbidden("Super admin only");
		}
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
			case "staff", "scanner", "supervisor", "box_office" -> true;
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

	/**
	 * Gate work (checking tickets, syncing offline scans, the till) needs a gate session: the PIN sign-in an
	 * organiser issues for one event. A SUPERVISOR or SCANNER role on a normal account is not enough on its own.
	 */
	public static void requireGateSession(AuthUser user) {
		requireGateStaff(user);
		if (user.eventId() == null) {
			throw ApiException.forbidden("Sign in to the gate for this event with your organiser PIN first");
		}
	}

	public static boolean assignedTo(AuthUser user, UUID eventId) {
		return user != null && user.eventId() != null && user.eventId().equals(eventId);
	}

	public static void requireScanCache(AuthUser user, UUID eventId) {
		requireGateStaff(user);
		if (eventId == null || user.eventId() == null || !user.eventId().equals(eventId)) {
			throw ApiException.forbidden("Scan cache is only for your gate");
		}
	}
}
