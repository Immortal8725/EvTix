package za.vula.api.shop;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import za.vula.api.common.ApiException;

/** Pure rules for post emoji reactions and comments. */
public final class PostEngagementRules {
	public static final List<String> EMOJIS = List.of("HEART", "FIRE", "CLAP", "LAUGH", "HYPE");
	public static final int COMMENT_MAX = 1000;

	private PostEngagementRules() {}

	public enum Action { ADD, SWITCH, REMOVE }

	/** Normalises and validates a reaction name (case-insensitive). */
	public static String requireEmoji(String raw) {
		if (raw == null || raw.isBlank()) {
			throw ApiException.bad("Choose a reaction.");
		}
		String norm = raw.trim().toUpperCase(Locale.ROOT);
		// Accept the emoji characters too, for older or third-party clients.
		norm = switch (norm) {
			case "❤", "❤️", "LOVE", "LIKE" -> "HEART";
			case "🔥" -> "FIRE";
			case "👏" -> "CLAP";
			case "😂" -> "LAUGH";
			case "🙌", "HYPE!" -> "HYPE";
			default -> norm;
		};
		if (!EMOJIS.contains(norm)) {
			throw ApiException.bad("Unknown reaction. Choose HEART, FIRE, CLAP, LAUGH or HYPE.");
		}
		return norm;
	}

	/** Same emoji again removes it, a different emoji switches, none adds. */
	public static Action nextAction(String current, String picked) {
		if (current == null) {
			return Action.ADD;
		}
		return current.equals(picked) ? Action.REMOVE : Action.SWITCH;
	}

	/** Resulting reaction after applying the picked emoji (null when removed). */
	public static String nextReaction(String current, String picked) {
		return nextAction(current, picked) == Action.REMOVE ? null : picked;
	}

	public static Map<String, Integer> emptyCounts() {
		Map<String, Integer> m = new LinkedHashMap<>();
		for (String e : EMOJIS) {
			m.put(e, 0);
		}
		return m;
	}

	public static int total(Map<String, Integer> counts) {
		int t = 0;
		for (Integer v : counts.values()) {
			t += v == null ? 0 : v;
		}
		return t;
	}

	/** Trims a comment and validates it is non-blank and at most 1000 characters. */
	public static String requireCommentBody(String raw) {
		String body = raw == null ? "" : raw.trim();
		if (body.isEmpty()) {
			throw ApiException.bad("Write a comment first.");
		}
		if (body.length() > COMMENT_MAX) {
			throw ApiException.bad("Comments can be up to " + COMMENT_MAX + " characters.");
		}
		return body;
	}

	/** A comment can be deleted by its author, the post owner, or an admin. */
	public static boolean canDeleteComment(UUID callerId, UUID commentAuthorId, UUID postAuthorId, boolean admin) {
		if (callerId == null) {
			return false;
		}
		return admin || callerId.equals(commentAuthorId) || callerId.equals(postAuthorId);
	}
}
