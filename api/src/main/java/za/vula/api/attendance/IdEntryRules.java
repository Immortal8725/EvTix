package za.vula.api.attendance;

import java.security.SecureRandom;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import za.vula.api.common.Util;
import za.vula.api.phoneless.PhonelessRules;

/**
 * Lost-phone entry: crew check the physical ID, type its number, and the holder says their personal backup code.
 * Full ID numbers are never stored or logged: only an HMAC with the server secret and the last 4 digits.
 */
public final class IdEntryRules {
	private IdEntryRules() {}

	public static final String SA_ID = "sa_id";
	public static final String PASSPORT = "passport";
	/** No 0/O, 1/I/L: easy to say out loud at a noisy gate. */
	static final String ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
	public static final int CODE_LEN = 6;
	public static final int MAX_WRONG = 5;
	public static final long LOCK_MS = 15 * 60_000L;
	private static final SecureRandom RNG = new SecureRandom();

	/** Normalised number, or null when it isn't a valid SA ID (13 digits + Luhn) / plausible passport number. */
	public static String normalise(String kind, String raw) {
		if (raw == null) return null;
		if (SA_ID.equals(kind)) {
			String d = raw.replaceAll("\\D", "");
			return d.length() == 13 && PhonelessRules.luhnOk(d) ? d : null;
		}
		if (PASSPORT.equals(kind)) {
			String p = raw.replaceAll("[\\s-]", "").toUpperCase(Locale.ROOT);
			return p.matches("[A-Z0-9]{6,12}") ? p : null;
		}
		return null;
	}

	public static String kind(String raw) {
		return PASSPORT.equalsIgnoreCase(raw) ? PASSPORT : SA_ID;
	}

	public static String idHash(String secret, String kind, String normalised) {
		return Util.hmacSha256(secret, "identry:" + kind + ":" + normalised);
	}

	public static String last4(String normalised) {
		return normalised.substring(normalised.length() - 4);
	}

	public static String newCode() {
		StringBuilder sb = new StringBuilder(CODE_LEN);
		for (int i = 0; i < CODE_LEN; i++) sb.append(ALPHABET.charAt(RNG.nextInt(ALPHABET.length())));
		return sb.toString();
	}

	public static String normaliseCode(String raw) {
		return raw == null ? "" : raw.replaceAll("[\\s-]", "").toUpperCase(Locale.ROOT);
	}

	public static String codeHash(String secret, java.util.UUID userId, String code) {
		return Util.hmacSha256(secret, "backup:" + userId + ":" + normaliseCode(code));
	}

	/** Wrong-code lockout: MAX_WRONG misses inside LOCK_MS locks the key for LOCK_MS from the last miss. */
	public static final class Lockout {
		private record State(int misses, long lastMs) {}
		private final Map<String, State> state = new ConcurrentHashMap<>();

		public boolean locked(String key, long now) {
			State s = state.get(key);
			if (s == null) return false;
			if (now - s.lastMs() > LOCK_MS) { state.remove(key); return false; }
			return s.misses() >= MAX_WRONG;
		}

		public void miss(String key, long now) {
			state.merge(key, new State(1, now), (a, b) -> now - a.lastMs() > LOCK_MS ? new State(1, now) : new State(a.misses() + 1, now));
		}

		public void clear(String key) {
			state.remove(key);
		}
	}
}
