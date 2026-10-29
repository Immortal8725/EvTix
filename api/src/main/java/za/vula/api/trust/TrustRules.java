package za.vula.api.trust;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.Set;
import za.vula.api.common.ApiException;

/** Pure rules for reviews, checkout questions, support requests and organiser API keys. */
public final class TrustRules {
	public static final Set<String> REVIEW_STATUSES = Set.of("visible", "hidden");
	public static final Set<String> SUPPORT_STATUSES = Set.of("open", "in_progress", "resolved", "closed");
	public static final Set<String> SUPPORT_TOPICS = Set.of("tickets", "refunds", "payments", "organiser", "account", "other");
	public static final Set<String> QUESTION_KINDS = Set.of("text", "choice", "yesno");
	public static final String KEY_PREFIX = "azx_live_";
	private static final SecureRandom RANDOM = new SecureRandom();

	private TrustRules() {}

	// ---------- Reviews ----------

	/** Only someone who was scanned in can review, and only once the event is over. */
	public static void requireCanReview(boolean attended, OffsetDateTime eventEnd, OffsetDateTime now) {
		if (eventEnd == null || now.isBefore(eventEnd)) {
			throw ApiException.bad("You can review once the event is over");
		}
		if (!attended) {
			throw ApiException.forbidden("Only ticket holders who attended can review");
		}
	}

	public static int rating(Object raw) {
		int r;
		try {
			r = Integer.parseInt(String.valueOf(raw).trim());
		} catch (NumberFormatException e) {
			throw ApiException.bad("Rating must be 1 to 5");
		}
		if (r < 1 || r > 5) {
			throw ApiException.bad("Rating must be 1 to 5");
		}
		return r;
	}

	public static String text(Object raw, int max) {
		if (raw == null) {
			return "";
		}
		String s = raw.toString().trim().replaceAll("[\\p{Cntrl}&&[^\n]]", "");
		return s.length() > max ? s.substring(0, max) : s;
	}

	public static double average(List<Integer> ratings) {
		if (ratings == null || ratings.isEmpty()) {
			return 0;
		}
		double sum = 0;
		for (int r : ratings) {
			sum += r;
		}
		return Math.round(sum / ratings.size() * 10) / 10.0;
	}

	// ---------- Checkout questions ----------

	public record Question(String id, String ticketTypeId, String label, String kind, List<String> options, boolean required,
			String purpose) {}

	/** Validates an organiser's question; POPIA: every question must say why it is asked. */
	public static Question question(Map<String, Object> q) {
		String label = text(q.get("label"), 200);
		if (label.isBlank()) {
			throw ApiException.bad("Each question needs wording");
		}
		String kind = text(q.get("kind"), 10).toLowerCase();
		if (!QUESTION_KINDS.contains(kind)) {
			throw ApiException.bad("Question type must be text, choice or yes/no");
		}
		String purpose = text(q.get("purpose"), 200);
		if (purpose.isBlank()) {
			throw ApiException.bad("Say why you need the answer to \"" + label + "\" (POPIA)");
		}
		List<String> options = new ArrayList<>();
		if ("choice".equals(kind)) {
			if (q.get("options") instanceof List<?> list) {
				for (Object o : list) {
					String opt = text(o, 80);
					if (!opt.isBlank() && !options.contains(opt)) {
						options.add(opt);
					}
				}
			}
			if (options.size() < 2 || options.size() > 20) {
				throw ApiException.bad("A choice question needs 2 to 20 options");
			}
		}
		if (looksSensitive(label)) {
			throw ApiException.bad("Don't ask for ID numbers, health, religion, race or banking details in a question");
		}
		String tt = q.get("ticketTypeId") == null || q.get("ticketTypeId").toString().isBlank() ? null : q.get("ticketTypeId").toString();
		return new Question(null, tt, label, kind, options, Boolean.TRUE.equals(q.get("required")), purpose);
	}

	/** POPIA special personal information and high-risk data should not be collected through free-form questions. */
	public static boolean looksSensitive(String label) {
		String l = label.toLowerCase();
		return l.matches(".*\\b(id number|identity number|passport|religion|race|ethnic|medical|health|hiv|disability|bank account|card number|cvv|pin|password|sexual)\\b.*");
	}

	/** Checks a buyer's answer; returns the cleaned answer, or "" for a skipped optional question. */
	public static String answer(Question q, Object raw) {
		String a = text(raw, 500);
		if (a.isBlank()) {
			if (q.required()) {
				throw ApiException.bad("Please answer: " + q.label());
			}
			return "";
		}
		if ("yesno".equals(q.kind())) {
			String l = a.toLowerCase();
			if (!l.equals("yes") && !l.equals("no")) {
				throw ApiException.bad("Answer yes or no: " + q.label());
			}
			return l.equals("yes") ? "Yes" : "No";
		}
		if ("choice".equals(q.kind()) && !q.options().contains(a)) {
			throw ApiException.bad("Pick one of the options: " + q.label());
		}
		return a;
	}

	/** True when a question applies to an order containing these ticket types. */
	public static boolean applies(Question q, Set<String> ticketTypeIds) {
		return q.ticketTypeId() == null || ticketTypeIds.contains(q.ticketTypeId());
	}

	public static String csv(Object v) {
		String s = v == null ? "" : v.toString();
		if (!s.isEmpty() && "=+-@\t\r".indexOf(s.charAt(0)) >= 0) {
			s = "'" + s; // stop spreadsheet formula injection
		}
		if (s.contains(",") || s.contains("\"") || s.contains("\n")) {
			s = "\"" + s.replace("\"", "\"\"") + "\"";
		}
		return s;
	}

	// ---------- Support ----------

	public static void requireSupportStatus(String status) {
		if (!SUPPORT_STATUSES.contains(status)) {
			throw ApiException.bad("Status must be open, in_progress, resolved or closed");
		}
	}

	public static String topic(Object raw) {
		String t = text(raw, 30).toLowerCase();
		return SUPPORT_TOPICS.contains(t) ? t : "other";
	}

	// ---------- API keys ----------

	public static String newKey() {
		byte[] b = new byte[24];
		RANDOM.nextBytes(b);
		return KEY_PREFIX + HexFormat.of().formatHex(b);
	}

	public static String hash(String key) {
		try {
			return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(key.getBytes(StandardCharsets.UTF_8)));
		} catch (Exception e) {
			throw new IllegalStateException(e);
		}
	}

	public static String prefix(String key) {
		return key.substring(0, Math.min(key.length(), KEY_PREFIX.length() + 4));
	}

	public static boolean wellFormed(String key) {
		return key != null && key.startsWith(KEY_PREFIX) && key.length() == KEY_PREFIX.length() + 48;
	}
}
