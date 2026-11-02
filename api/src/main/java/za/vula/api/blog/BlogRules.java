package za.vula.api.blog;

import java.text.Normalizer;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import za.vula.api.common.ApiException;
import za.vula.api.security.AccessPolicy;

/** Pure rules for blog posts, kept apart from the database so they are easy to test. */
public final class BlogRules {
	private BlogRules() {}

	public static final String DRAFT = "draft";
	public static final String PUBLISHED = "published";
	public static final int MAX_TITLE = 160;
	public static final int MAX_EXCERPT = 300;
	public static final int MAX_BODY = 60_000;
	public static final int MAX_TAGS = 6;

	/** Super admins can always write; anyone else needs a blog_writers grant. Checked on the server for every write. */
	public static boolean canWrite(String role, boolean granted) {
		return AccessPolicy.isSuperAdmin(role) || granted;
	}

	public static String title(String raw) {
		String t = raw == null ? "" : raw.trim();
		if (t.isEmpty()) throw ApiException.bad("Give the post a title");
		if (t.length() > MAX_TITLE) throw ApiException.bad("Titles must be " + MAX_TITLE + " characters or fewer");
		return t;
	}

	public static String excerpt(String raw) {
		if (raw == null || raw.isBlank()) return null;
		String e = raw.trim();
		if (e.length() > MAX_EXCERPT) throw ApiException.bad("The summary must be " + MAX_EXCERPT + " characters or fewer");
		return e;
	}

	public static String body(String raw) {
		String b = raw == null ? "" : raw;
		if (b.length() > MAX_BODY) throw ApiException.bad("The post is too long");
		return b;
	}

	public static String slug(String raw) {
		String s = Normalizer.normalize(raw == null ? "" : raw, Normalizer.Form.NFD).replaceAll("\\p{M}", "")
				.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]+", "-").replaceAll("(^-+|-+$)", "");
		if (s.length() > 120) s = s.substring(0, 120).replaceAll("-+$", "");
		if (s.isEmpty()) throw ApiException.bad("Give the post a title or link name with letters or numbers");
		return s;
	}

	public static List<String> tags(Object raw) {
		List<String> in = new ArrayList<>();
		if (raw instanceof List<?> l) l.forEach(o -> in.add(String.valueOf(o)));
		else if (raw instanceof String s) in.addAll(List.of(s.split(",")));
		LinkedHashSet<String> out = new LinkedHashSet<>();
		for (String t : in) {
			String c = t.trim().toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9 -]", "").replaceAll("\\s+", "-");
			if (c.isEmpty()) continue;
			if (c.length() > 30) throw ApiException.bad("Tags must be 30 characters or fewer");
			out.add(c);
		}
		if (out.size() > MAX_TAGS) throw ApiException.bad("Use " + MAX_TAGS + " tags or fewer");
		return List.copyOf(out);
	}

	public static String joinTags(List<String> tags) {
		return tags.isEmpty() ? null : String.join(",", tags);
	}

	public static List<String> splitTags(String stored) {
		return stored == null || stored.isBlank() ? List.of() : List.of(stored.split(","));
	}

	/** Cover images must come from our media store or another https address, never javascript: or data: URLs. */
	public static String coverUrl(String raw) {
		if (raw == null || raw.isBlank()) return null;
		String u = raw.trim();
		if (!(u.startsWith("https://") || u.startsWith("/api/v1/media/"))) throw ApiException.bad("Cover images must be an https link");
		return u;
	}

	public static int pageSize(Integer size) {
		return size == null ? 12 : Math.max(1, Math.min(size, 50));
	}
}
