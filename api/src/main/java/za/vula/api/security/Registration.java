package za.vula.api.security;

import java.util.Locale;
import za.vula.api.common.ApiException;

/** Validation for the one-time registration step. */
public final class Registration {
	private Registration() {}

	public record Name(String first, String last) {}

	public static Name fullName(String raw) {
		String t = raw == null ? "" : raw.trim().replaceAll("\\s+", " ");
		if (t.length() < 3 || !t.contains(" ")) {
			throw ApiException.bad("Enter your full name (first name and surname)");
		}
		if (t.length() > 120 || !t.matches("[\\p{L}' .-]+")) {
			throw ApiException.bad("Use letters only in your name");
		}
		int i = t.lastIndexOf(' ');
		return new Name(t.substring(0, i), t.substring(i + 1));
	}

	public static String email(String raw) {
		if (raw == null || raw.isBlank()) return null;
		String t = raw.trim().toLowerCase(Locale.ROOT);
		if (t.length() > 160 || !t.matches("[^@\\s]+@[^@\\s]+\\.[^@\\s]+")) {
			throw ApiException.bad("That email address doesn't look right");
		}
		return t;
	}

	/** SA ID (13 digits with a valid Luhn check digit) or a passport number (6 to 12 letters/digits). */
	public static String idNumber(String raw) {
		if (raw == null || raw.isBlank()) return null;
		String t = raw.replaceAll("\\s", "").toUpperCase(Locale.ROOT);
		if (t.matches("\\d{13}")) {
			if (!luhn(t)) throw ApiException.bad("That SA ID number isn't valid");
			return t;
		}
		if (t.matches("[A-Z0-9]{6,12}")) return t;
		throw ApiException.bad("Enter a 13-digit SA ID number or a passport number");
	}

	static boolean luhn(String digits) {
		int sum = 0;
		boolean alt = false;
		for (int i = digits.length() - 1; i >= 0; i--) {
			int n = digits.charAt(i) - '0';
			if (alt) {
				n *= 2;
				if (n > 9) n -= 9;
			}
			sum += n;
			alt = !alt;
		}
		return sum % 10 == 0;
	}
}
