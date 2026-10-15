package za.vula.api.common;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;

public final class CrewRules {
	/** Skill categories. The first five are the original gate/production roles; the rest came with crew profiles. */
	public static final List<String> ROLES = List.of("sound", "security", "bar", "lighting", "doors",
			"photographer", "videographer", "camera", "dj", "mc", "usher", "decor", "makeup", "medic", "stage", "runner");
	/** Skills whose profiles should show a portfolio (photos, video or mixes). */
	public static final Set<String> PORTFOLIO_SKILLS = Set.of("photographer", "videographer", "camera", "dj", "decor", "makeup");
	public static final List<String> SHIFTS = List.of("load-in", "doors", "show", "strike");
	private static final Set<String> ROLE_SET = Set.copyOf(ROLES);
	private static final Set<String> SHIFT_SET = Set.copyOf(SHIFTS);

	private CrewRules() {}

	public static String role(String raw) {
		if (raw == null || raw.isBlank()) {
			throw ApiException.bad("Pick a crew role");
		}
		String role = raw.trim().toLowerCase();
		if (!ROLE_SET.contains(role)) {
			throw ApiException.bad("Pick a crew skill from the list");
		}
		return role;
	}

	public static String shift(String raw) {
		if (raw == null || raw.isBlank()) {
			throw ApiException.bad("Pick a shift");
		}
		String shift = raw.trim().toLowerCase();
		if (!SHIFT_SET.contains(shift)) {
			throw ApiException.bad("Shift must be load-in, doors, show, or strike");
		}
		return shift;
	}

	public static List<String> rolesOf(Object raw) {
		List<String> out = new ArrayList<>();
		if (raw instanceof List<?> list) {
			for (Object item : list) {
				addRole(out, item);
			}
		} else if (raw != null && !raw.toString().isBlank()) {
			for (String part : raw.toString().split(",")) {
				addRole(out, part);
			}
		}
		if (out.isEmpty()) {
			throw ApiException.bad("Pick at least one role");
		}
		return List.copyOf(out);
	}

	public static String joinRoles(List<String> roles) {
		return String.join(",", roles);
	}

	public static List<String> splitRoles(String stored) {
		if (stored == null || stored.isBlank()) {
			return List.of();
		}
		return List.of(stored.split(","));
	}

	public static String label(String role) {
		return switch (role) {
			case "sound" -> "Sound";
			case "security" -> "Security";
			case "bar" -> "Bar";
			case "lighting" -> "Lighting";
			case "doors" -> "Doors";
			case "photographer" -> "Photographer";
			case "videographer" -> "Videographer";
			case "camera" -> "Camera operator";
			case "dj" -> "DJ";
			case "mc" -> "MC";
			case "usher" -> "Usher";
			case "decor" -> "Décor";
			case "makeup" -> "Make-up";
			case "medic" -> "Medic";
			case "stage" -> "Stagehand";
			case "runner" -> "Runner";
			case "load-in" -> "Load-in";
			case "show" -> "Show";
			case "strike" -> "Strike";
			default -> role;
		};
	}

	public static BigDecimal responseAmount(String kind, Object amount) {
		if ("interest".equals(kind)) {
			return null;
		}
		if (!"bid".equals(kind)) {
			throw ApiException.bad("Response must be a bid or interest");
		}
		return requiredRate(amount);
	}

	public static BigDecimal requiredRate(Object raw) {
		BigDecimal rate = optionalRate(raw);
		if (rate == null) {
			throw ApiException.bad("Add a rand rate");
		}
		return rate;
	}

	public static BigDecimal optionalRate(Object raw) {
		if (raw == null || raw.toString().isBlank()) {
			return null;
		}
		try {
			BigDecimal value = new BigDecimal(raw.toString().trim());
			if (value.signum() <= 0) {
				throw ApiException.bad("Rate must be more than zero");
			}
			return Util.money(value);
		} catch (NumberFormatException ex) {
			throw ApiException.bad("Enter the rate in rand");
		}
	}

	public static int headcount(Object raw) {
		if (raw == null || raw.toString().isBlank()) {
			return 1;
		}
		try {
			int count = Integer.parseInt(raw.toString().trim());
			if (count < 1 || count > 40) {
				throw ApiException.bad("Headcount must be between 1 and 40");
			}
			return count;
		} catch (NumberFormatException ex) {
			throw ApiException.bad("Headcount must be a number");
		}
	}

	public static String statusFor(int headcount, int picked) {
		if (headcount < 1) {
			throw ApiException.bad("Headcount must be at least 1");
		}
		return picked >= headcount ? "filled" : "open";
	}

	public static String note(Object raw) {
		if (raw == null) {
			return "";
		}
		String text = raw.toString().trim();
		if (text.length() > 500) {
			throw ApiException.bad("Keep the note under 500 characters");
		}
		return text;
	}

	public static String bio(Object raw) {
		if (raw == null) {
			return "";
		}
		String text = raw.toString().trim();
		if (text.length() > 500) {
			throw ApiException.bad("Keep the bio under 500 characters");
		}
		return text;
	}

	public static String city(Object raw) {
		if (raw == null || raw.toString().isBlank()) {
			throw ApiException.bad("Add a city");
		}
		String city = raw.toString().trim();
		if (city.length() > 100) {
			throw ApiException.bad("City name is too long");
		}
		return city;
	}

	public static String personName(Object raw) {
		if (raw == null || raw.toString().isBlank()) {
			throw ApiException.bad("Add your name");
		}
		String name = raw.toString().trim();
		if (name.length() > 80) {
			throw ApiException.bad("Name is too long");
		}
		return name;
	}

	public static void requireRoster(boolean onRoster) {
		if (!onRoster) {
			throw ApiException.forbidden("Register as Azantix crew first");
		}
	}

	public static void requireOrganiser(boolean organiser) {
		if (!organiser) {
			throw ApiException.forbidden("Organiser only");
		}
	}

	public static void rejectGate(boolean gateSession) {
		if (gateSession) {
			throw ApiException.forbidden("Gate sessions stay on the gate");
		}
	}

	public static void holdsRole(List<String> crewRoles, String needRole) {
		if (crewRoles == null || !crewRoles.contains(needRole)) {
			throw ApiException.forbidden("Your Azantix roles do not include " + label(needRole));
		}
	}

	public static String accountRoleAfterJoin(String role) {
		String current = role == null ? "buyer" : role.toLowerCase();
		if ("staff".equals(current) || "scanner".equals(current) || "supervisor".equals(current)) {
			throw ApiException.forbidden("Gate accounts stay on the gate");
		}
		if ("buyer".equals(current)) {
			return "crew";
		}
		return current;
	}

	private static void addRole(List<String> out, Object raw) {
		if (raw == null || raw.toString().isBlank()) {
			return;
		}
		String role = role(raw.toString());
		if (!out.contains(role)) {
			out.add(role);
		}
	}
}
