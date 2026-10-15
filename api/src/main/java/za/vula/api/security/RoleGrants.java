package za.vula.api.security;

import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import za.vula.api.common.ApiException;

/**
 * One number, many roles. Granted roles live in users.roles; users.role is the active one.
 * Switching only ever picks from the granted list, and the server re-checks it on every switch.
 */
public final class RoleGrants {
	private RoleGrants() {}

	/** Order used by the role picker. */
	public static final List<String> ORDER = List.of("buyer", "organizer", "crew", "vendor", "staff", "scanner",
			"supervisor", "campus", "affiliate", "ambassador", "admin", "super_admin");

	/** Roles a super admin may grant, and a user may request. */
	public static final List<String> GRANTABLE = List.of("organizer", "crew", "vendor", "staff", "scanner",
			"supervisor", "affiliate", "ambassador", "admin", "super_admin");

	public static String requestable(String role) {
		String r = normalise(role);
		if (!GRANTABLE.contains(r)) {
			throw ApiException.bad("Unknown role. Choose one of " + String.join(", ", GRANTABLE));
		}
		return r;
	}

	public static List<String> split(String csv) {
		Set<String> out = new LinkedHashSet<>();
		if (csv != null) {
			for (String r : csv.split(",")) {
				String t = normalise(r);
				if (!t.isEmpty()) out.add(t);
			}
		}
		if (out.isEmpty()) out.add("buyer");
		List<String> sorted = new ArrayList<>(out);
		sorted.sort((a, b) -> Integer.compare(rank(a), rank(b)));
		return sorted;
	}

	public static String join(List<String> roles) {
		return String.join(",", roles);
	}

	public static String grant(String csv, String role) {
		String r = normalise(role);
		List<String> list = new ArrayList<>(split(csv));
		if (!r.isEmpty() && !list.contains(r)) list.add(r);
		return join(split(join(list)));
	}

	public static String revoke(String csv, String role) {
		String r = normalise(role);
		List<String> list = new ArrayList<>(split(csv));
		list.remove(r);
		if (!list.contains("buyer")) list.add(0, "buyer");
		return join(list);
	}

	/** Returns the role to switch to, or throws 403 if it was never granted. */
	public static String requireGranted(String csv, String wanted) {
		String r = normalise(wanted);
		if (r.isEmpty() || !split(csv).contains(r)) {
			throw ApiException.forbidden("That role has not been granted to your number");
		}
		return r;
	}

	static String normalise(String role) {
		if (role == null) return "";
		String r = role.trim().toLowerCase(Locale.ROOT).replace('-', '_').replace(' ', '_');
		return "organiser".equals(r) ? "organizer" : r;
	}

	private static int rank(String role) {
		int i = ORDER.indexOf(role);
		return i < 0 ? ORDER.size() : i;
	}
}
