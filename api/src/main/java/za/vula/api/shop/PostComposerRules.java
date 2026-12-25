package za.vula.api.shop;

import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import za.vula.api.common.ApiException;

/**
 * Validation for the optional New post composer metadata (feeling/activity, tagged people, background style).
 * Kept free of database access so it can be unit tested directly.
 */
public final class PostComposerRules {
	private PostComposerRules() {}

	/** Feelings and activities offered by the composer, stored with their display label. */
	public static final List<String> FEELINGS = List.of(
			"Celebrating", "Vibing", "Excited", "Grateful", "Attending", "Performing",
			"Chilling", "Inspired", "Travelling", "Blessed");

	/** Allowlisted text-post background keys (Azantix identity gradients). */
	public static final Set<String> BACKGROUNDS = Set.of("gold-obsidian", "sunset", "royal", "emerald", "crimson");

	public static final int MAX_TAGS = 10;

	private static final Map<String, String> FEELING_LOOKUP = buildFeelingLookup();

	private static Map<String, String> buildFeelingLookup() {
		Map<String, String> m = new java.util.HashMap<>();
		for (String f : FEELINGS) {
			m.put(f.toLowerCase(Locale.ROOT), f);
		}
		return m;
	}

	/** Returns the canonical feeling label, or null when blank. Unknown feelings are rejected. */
	public static String cleanFeeling(String raw) {
		if (raw == null || raw.isBlank()) {
			return null;
		}
		String key = raw.trim().toLowerCase(Locale.ROOT);
		if (key.startsWith("feeling ")) {
			key = key.substring("feeling ".length()).trim();
		}
		String canonical = FEELING_LOOKUP.get(key);
		if (canonical == null) {
			throw ApiException.bad("Choose a feeling or activity from the list.");
		}
		return canonical;
	}

	/**
	 * Returns the allowlisted background key, or null when blank / "none".
	 * A background only applies to text-only posts, so it is dropped when a photo is attached.
	 */
	public static String cleanBackground(String raw, boolean hasImage) {
		if (raw == null || raw.isBlank() || hasImage) {
			return null;
		}
		String key = raw.trim().toLowerCase(Locale.ROOT);
		if ("none".equals(key)) {
			return null;
		}
		if (!BACKGROUNDS.contains(key)) {
			throw ApiException.bad("Choose a background from the list.");
		}
		return key;
	}

	/** Normalises tagged handles: strips @, lowercases, validates the handle format, de-duplicates, caps at 10. */
	public static List<String> cleanTaggedHandles(List<String> raw) {
		List<String> out = new ArrayList<>();
		if (raw == null) {
			return out;
		}
		Set<String> seen = new LinkedHashSet<>();
		for (String h : raw) {
			if (h == null) {
				continue;
			}
			String cleaned = h.trim();
			while (cleaned.startsWith("@")) {
				cleaned = cleaned.substring(1);
			}
			cleaned = cleaned.toLowerCase(Locale.ROOT);
			if (cleaned.isEmpty()) {
				continue;
			}
			if (!cleaned.matches("^[a-z0-9](?:[a-z0-9._]{1,28}[a-z0-9])$") || cleaned.contains("..")) {
				throw ApiException.bad("@" + cleaned.replaceAll("[^a-z0-9._]", "") + " is not a valid @handle.");
			}
			seen.add(cleaned);
		}
		if (seen.size() > MAX_TAGS) {
			throw ApiException.bad("You can tag up to " + MAX_TAGS + " people on a post.");
		}
		out.addAll(seen);
		return out;
	}

	/** Stores tagged handles as a compact JSON array of safe handle strings. */
	public static String encodeTaggedHandles(List<String> handles) {
		if (handles == null || handles.isEmpty()) {
			return null;
		}
		StringBuilder sb = new StringBuilder("[");
		for (int i = 0; i < handles.size(); i++) {
			if (i > 0) {
				sb.append(',');
			}
			sb.append('"').append(handles.get(i)).append('"');
		}
		return sb.append(']').toString();
	}

	/** Reads stored tagged handles (JSON array or comma-separated). Never throws on bad stored data. */
	public static List<String> decodeTaggedHandles(String stored) {
		List<String> out = new ArrayList<>();
		if (stored == null || stored.isBlank()) {
			return out;
		}
		String body = stored.trim();
		if (body.startsWith("[") && body.endsWith("]")) {
			body = body.substring(1, body.length() - 1);
		}
		for (String part : body.split(",")) {
			String h = part.trim().replace("\"", "").toLowerCase(Locale.ROOT);
			if (h.startsWith("@")) {
				h = h.substring(1);
			}
			if (!h.isEmpty() && h.matches("^[a-z0-9._]+$") && !out.contains(h)) {
				out.add(h);
			}
		}
		return out;
	}
}
