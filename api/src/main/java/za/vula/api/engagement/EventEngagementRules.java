package za.vula.api.engagement;

import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import za.vula.api.common.ApiException;

/** Pure validation for event-feed Like, Save, Going and comments. */
public final class EventEngagementRules {
	private EventEngagementRules() {}

	public static final Set<String> KINDS = Set.of("LIKE", "SAVE", "GOING");
	public static final int COMMENT_MAX = 500;
	public static final int MAX_BATCH = 60;

	public static String requireKind(String raw) {
		String k = raw == null ? "" : raw.trim().toUpperCase(Locale.ROOT);
		if (!KINDS.contains(k)) {
			throw ApiException.bad("Choose Like, Save or Going.");
		}
		return k;
	}

	public static String requireCommentBody(String raw) {
		String body = raw == null ? "" : raw.trim();
		if (body.isEmpty()) {
			throw ApiException.bad("Write a comment first.");
		}
		if (body.length() > COMMENT_MAX) {
			throw ApiException.bad("Comments can be at most 500 characters.");
		}
		return body;
	}

	/** Parses "id1,id2" into distinct UUIDs, keeping the order given. Invalid ids are rejected. */
	public static List<UUID> parseIds(String raw) {
		LinkedHashSet<UUID> out = new LinkedHashSet<>();
		if (raw == null || raw.isBlank()) {
			return new ArrayList<>();
		}
		for (String part : raw.split(",")) {
			String s = part.trim();
			if (s.isEmpty()) continue;
			try {
				out.add(UUID.fromString(s));
			} catch (IllegalArgumentException ex) {
				throw ApiException.bad("That event list is not valid.");
			}
		}
		if (out.size() > MAX_BATCH) {
			throw ApiException.bad("Ask for at most " + MAX_BATCH + " events at a time.");
		}
		return new ArrayList<>(out);
	}

	public static boolean canDeleteComment(UUID callerId, UUID authorId, boolean admin) {
		return admin || (callerId != null && callerId.equals(authorId));
	}
}
