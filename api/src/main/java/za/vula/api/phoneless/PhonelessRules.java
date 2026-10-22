package za.vula.api.phoneless;

import java.math.BigDecimal;
import java.security.SecureRandom;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TreeMap;
import java.util.concurrent.ConcurrentHashMap;
import za.vula.api.common.Util;

/** Pure rules for phoneless access. No database, so every rule is unit-tested. */
public final class PhonelessRules {
	/** No 0/O, 1/I/L, 5/S or 2/Z: easy to read out loud and type on a basic phone. */
	public static final String ALPHABET = "346789ABCDEFGHJKMNPQRTUVWXY";
	public static final int CODE_LENGTH = 8;
	public static final String PRINT_PREFIX = "AZP1";
	public static final ZoneId SA = ZoneId.of("Africa/Johannesburg");
	private static final SecureRandom RANDOM = new SecureRandom();

	private PhonelessRules() {}

	/** An 8-character door code, shown as XXXX-XXXX. About 39 bits: fine with rate limiting and single use. */
	public static String newDoorCode() {
		StringBuilder b = new StringBuilder();
		for (int i = 0; i < CODE_LENGTH; i++) {
			b.append(ALPHABET.charAt(RANDOM.nextInt(ALPHABET.length())));
		}
		return b.substring(0, 4) + "-" + b.substring(4);
	}

	/** Uppercase and strip spaces and dashes. Letters outside the alphabet are rejected, not guessed. */
	public static String normaliseCode(String raw) {
		if (raw == null) return "";
		return raw.toUpperCase(Locale.ROOT).replaceAll("[\\s-]", "");
	}

	public static boolean wellFormed(String normalised) {
		if (normalised.length() != CODE_LENGTH) return false;
		for (char c : normalised.toCharArray()) {
			if (ALPHABET.indexOf(c) < 0) return false;
		}
		return true;
	}

	/** Codes are stored only as a keyed hash, scoped to the event so the same code on two events cannot collide. */
	public static String codeHash(String secret, String eventId, String code) {
		return Util.hmacSha256(secret, "door-code|" + eventId + "|" + normaliseCode(code));
	}

	public static String hint(String code) {
		String n = normaliseCode(code);
		return n.length() < 2 ? n : n.substring(n.length() - 2);
	}

	/** SMS copy: short, works on any phone, never carries a link the guest must open. */
	public static String smsBody(String eventTitle, String when, String code, String reference) {
		String title = eventTitle == null ? "your event" : eventTitle;
		if (title.length() > 40) title = title.substring(0, 40);
		return "Azantix ticket: " + title + ", " + when + ". Door code " + code + " (ref " + reference
				+ "). Show this SMS at the gate. One entry only. Do not share it.";
	}

	/** What we keep in the notification log: never the code itself. */
	public static String smsLogNotice(String code) {
		return "Ticket SMS with door code ending " + hint(code) + ".";
	}

	// ---- Printable ticket token: AZP1.<ticketId>.<nonce>.<sig> ----

	public static String printToken(String secret, String ticketId, String eventId, String nonce) {
		return PRINT_PREFIX + "." + ticketId + "." + nonce + "." + printSig(secret, ticketId, eventId, nonce);
	}

	static String printSig(String secret, String ticketId, String eventId, String nonce) {
		return Util.hmacSha256(secret, "print|" + eventId + "|" + ticketId + "|" + nonce).substring(0, 32);
	}

	public record PrintToken(String ticketId, String nonce, String sig) {}

	public static PrintToken parsePrint(String raw) {
		if (raw == null) return null;
		String[] parts = raw.trim().split("\\.");
		if (parts.length != 4 || !PRINT_PREFIX.equals(parts[0])) return null;
		return new PrintToken(parts[1], parts[2], parts[3]);
	}

	public static boolean isPrintToken(String raw) {
		return raw != null && raw.trim().startsWith(PRINT_PREFIX + ".");
	}

	public static boolean printValid(String secret, PrintToken t, String eventId, String currentNonce) {
		if (t == null || currentNonce == null || !currentNonce.equals(t.nonce())) return false;
		String expect = printSig(secret, t.ticketId(), eventId, t.nonce());
		return java.security.MessageDigest.isEqual(expect.getBytes(), t.sig().getBytes());
	}

	// ---- Named guest, POPIA-minimal ----

	public record GuestId(String last4, String hash, String fullHash, String salt) {
		public GuestId(String last4, String hash) {
			this(last4, hash, null, null);
		}
	}

	/** Salted keyed hash of a full 13-digit ID. The number itself is never stored or logged. */
	public static String fullIdHash(String secret, String salt, String id13) {
		return Util.hmacSha256(secret, "guest-id-full|" + salt + "|" + id13);
	}

	/**
	 * Pulls the 13-digit ID from a scanned barcode. Smart ID card (PDF417 on the back): fields are '|'-separated and
	 * the ID number is one of them. Green ID book (Code 39/128): the barcode is the ID number itself.
	 * Returns null unless exactly a Luhn-valid 13-digit number is found. Nothing else on the card is kept.
	 */
	public static String idFromBarcode(String raw) {
		if (raw == null) return null;
		for (String part : raw.split("[|\\^;\\n\\r]")) {
			String d = part.trim();
			if (d.matches("\\d{13}") && luhnOk(d)) return d;
		}
		java.util.regex.Matcher m = java.util.regex.Pattern.compile("(?<!\\d)(\\d{13})(?!\\d)").matcher(raw);
		while (m.find()) {
			if (luhnOk(m.group(1))) return m.group(1);
		}
		return null;
	}

	/** Match a scanned or typed ID to a named guest. Full hash when we have it, otherwise the last 4. */
	public static boolean idMatches(String secret, String id, String last4Hash, String fullHash, String salt) {
		if (id == null) return false;
		if (fullHash != null && salt != null && id.length() == 13) {
			return java.security.MessageDigest.isEqual(fullHash.getBytes(), fullIdHash(secret, salt, id).getBytes());
		}
		if (last4Hash == null || id.length() < 4) return false;
		String l4 = Util.hmacSha256(secret, "guest-id|" + id.substring(id.length() - 4));
		return java.security.MessageDigest.isEqual(last4Hash.getBytes(), l4.getBytes());
	}

	/** Accepts a full 13-digit SA ID or just the last digits. Keeps only the last 4 and a keyed hash of what was typed. */
	public static GuestId minimiseId(String secret, String raw) {
		if (raw == null || raw.isBlank()) return new GuestId(null, null);
		String digits = raw.replaceAll("\\D", "");
		if (digits.length() < 4 || digits.length() > 13) {
			throw new IllegalArgumentException("Enter the full 13-digit ID number or at least the last 4 digits");
		}
		if (digits.length() == 13 && !luhnOk(digits)) {
			throw new IllegalArgumentException("That ID number does not look right. Check it, or enter only the last 4 digits");
		}
		String last4 = digits.substring(digits.length() - 4);
		String h = Util.hmacSha256(secret, "guest-id|" + last4);
		if (digits.length() == 13) {
			String salt = Util.randomHex(12);
			return new GuestId(last4, h, fullIdHash(secret, salt, digits), salt);
		}
		return new GuestId(last4, h);
	}

	/** South African ID numbers end in a Luhn check digit. */
	public static boolean luhnOk(String digits) {
		int sum = 0;
		boolean dbl = false;
		for (int i = digits.length() - 1; i >= 0; i--) {
			int d = digits.charAt(i) - '0';
			if (dbl) {
				d *= 2;
				if (d > 9) d -= 9;
			}
			sum += d;
			dbl = !dbl;
		}
		return sum % 10 == 0;
	}

	public static String cleanName(String raw) {
		if (raw == null) return null;
		String n = raw.trim().replaceAll("\\s+", " ");
		if (n.length() < 2 || n.length() > 120) {
			throw new IllegalArgumentException("Add the guest's full name (2 to 120 characters)");
		}
		return n;
	}

	/** Staff see the first name and initial only; the full name is on the guest's ID, which they check by eye. */
	public static String maskName(String full) {
		if (full == null || full.isBlank()) return "Guest";
		String[] parts = full.trim().split("\\s+");
		if (parts.length == 1) return parts[0];
		return parts[0] + " " + parts[parts.length - 1].charAt(0) + ".";
	}

	public static String maskPhone(String phone) {
		if (phone == null || phone.length() < 4) return "";
		return "••• ••• " + phone.substring(phone.length() - 4);
	}

	/** Search terms: at least 3 characters for names, 4 digits for ID or phone. Stops staff fishing through the guest list. */
	public static String searchKind(String q) {
		if (q == null) return "none";
		String t = q.trim();
		String digits = t.replaceAll("\\D", "");
		if (!digits.isEmpty() && digits.length() == t.replaceAll("[\\s+]", "").length()) {
			if (digits.length() == 4) return "id_last4";
			if (digits.length() >= 9) return "phone";
			return "none";
		}
		return t.length() >= 3 ? "name" : "none";
	}

	// ---- Rate limit for typed codes ----

	/** Sliding window per key (staff session). Typed codes are cheap to guess without it. */
	public static final class Limiter {
		private final int max;
		private final long windowMs;
		private final Map<String, Deque<Long>> hits = new ConcurrentHashMap<>();

		public Limiter(int max, long windowMs) {
			this.max = max;
			this.windowMs = windowMs;
		}

		public boolean allow(String key, long nowMs) {
			Deque<Long> q = hits.computeIfAbsent(key, k -> new ArrayDeque<>());
			synchronized (q) {
				while (!q.isEmpty() && nowMs - q.peekFirst() > windowMs) q.pollFirst();
				if (q.size() >= max) return false;
				q.addLast(nowMs);
				return true;
			}
		}
	}

	// ---- Box office ----

	public static final List<String> STAFF_ROLES = List.of("scanner", "supervisor", "box_office");

	public static String staffRole(Object raw) {
		String r = raw == null ? "scanner" : raw.toString().trim().toLowerCase(Locale.ROOT).replace(' ', '_');
		if ("staff".equals(r)) r = "scanner";
		if (!STAFF_ROLES.contains(r)) {
			throw new IllegalArgumentException("Role must be scanner, supervisor or box_office");
		}
		return r;
	}

	public record Sale(Instant at, String staff, String tender, BigDecimal amount, int tickets) {}

	/** Daily reconciliation in SA time: per day, per seller, cash and card counted separately. */
	public static List<Map<String, Object>> reconcile(List<Sale> sales) {
		Map<String, Map<String, Object>> rows = new TreeMap<>();
		for (Sale s : sales) {
			LocalDate day = s.at().atZone(SA).toLocalDate();
			String key = day + "|" + s.staff();
			Map<String, Object> r = rows.computeIfAbsent(key, k -> {
				Map<String, Object> m = new LinkedHashMap<>();
				m.put("day", day.toString());
				m.put("seller", s.staff());
				m.put("cash", BigDecimal.ZERO.setScale(2));
				m.put("card", BigDecimal.ZERO.setScale(2));
				m.put("cashSales", 0);
				m.put("cardSales", 0);
				m.put("tickets", 0);
				return m;
			});
			String t = "card".equals(s.tender()) ? "card" : "cash";
			r.put(t, ((BigDecimal) r.get(t)).add(s.amount()));
			r.put(t + "Sales", (Integer) r.get(t + "Sales") + 1);
			r.put("tickets", (Integer) r.get("tickets") + s.tickets());
		}
		return new ArrayList<>(rows.values());
	}

	public static BigDecimal total(List<Map<String, Object>> rows, String field) {
		BigDecimal sum = BigDecimal.ZERO.setScale(2);
		for (Map<String, Object> r : rows) sum = sum.add((BigDecimal) r.get(field));
		return sum;
	}
}
