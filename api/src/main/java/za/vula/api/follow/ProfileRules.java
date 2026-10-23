package za.vula.api.follow;

import java.net.URI;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import za.vula.api.common.ApiException;

/** Artist profile fields: genres and social links are checked before they are stored. */
public final class ProfileRules {
	private ProfileRules() {}

	public static final Map<String, Set<String>> SOCIAL_HOSTS = Map.of(
			"instagram", Set.of("instagram.com", "www.instagram.com"),
			"tiktok", Set.of("tiktok.com", "www.tiktok.com"),
			"x", Set.of("x.com", "twitter.com", "www.x.com", "www.twitter.com"),
			"facebook", Set.of("facebook.com", "www.facebook.com", "m.facebook.com"),
			"youtube", Set.of("youtube.com", "www.youtube.com", "m.youtube.com"),
			"spotify", Set.of("open.spotify.com"),
			"soundcloud", Set.of("soundcloud.com", "www.soundcloud.com"),
			"website", Set.of());

	public static String name(String raw) {
		String n = raw == null ? "" : raw.trim().replaceAll("\\s+", " ");
		if (n.length() < 2 || n.length() > 160) throw ApiException.bad("Give the artist a name (2 to 160 characters)");
		return n;
	}

	public static String bio(String raw) {
		if (raw == null || raw.isBlank()) return null;
		String b = raw.trim();
		if (b.length() > 1500) throw ApiException.bad("Keep the bio under 1500 characters");
		return b;
	}

	public static String genres(List<?> raw) {
		if (raw == null) return null;
		StringBuilder out = new StringBuilder();
		int n = 0;
		for (Object g : raw) {
			String t = String.valueOf(g).trim().toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9 &-]", "");
			if (t.isEmpty() || t.length() > 30) continue;
			if (++n > 6) throw ApiException.bad("Pick up to 6 genres");
			if (out.length() > 0) out.append(',');
			out.append(t);
		}
		return out.length() == 0 ? null : out.toString();
	}

	/** Keeps only https links on the expected host for each network; "website" may be any https site. */
	public static Map<String, String> socials(Map<?, ?> raw) {
		Map<String, String> out = new LinkedHashMap<>();
		if (raw == null) return out;
		for (var e : raw.entrySet()) {
			String key = String.valueOf(e.getKey()).toLowerCase(Locale.ROOT);
			String val = e.getValue() == null ? "" : String.valueOf(e.getValue()).trim();
			if (val.isEmpty()) continue;
			if (!SOCIAL_HOSTS.containsKey(key)) throw ApiException.bad("Unknown social link: " + key);
			URI u;
			try {
				u = URI.create(val);
			} catch (IllegalArgumentException ex) {
				throw ApiException.bad("That " + key + " link is not valid");
			}
			if (!"https".equalsIgnoreCase(u.getScheme()) || u.getHost() == null || u.getUserInfo() != null || val.length() > 300) {
				throw ApiException.bad("Use a full https link for " + key);
			}
			Set<String> hosts = SOCIAL_HOSTS.get(key);
			if (!hosts.isEmpty() && !hosts.contains(u.getHost().toLowerCase(Locale.ROOT))) {
				throw ApiException.bad("That does not look like a " + key + " link");
			}
			out.put(key, val);
		}
		return out;
	}

	public static String encodeSocials(Map<String, String> s) {
		StringBuilder b = new StringBuilder();
		s.forEach((k, v) -> b.append(k).append('\t').append(v).append('\n'));
		return b.toString();
	}

	public static Map<String, String> decodeSocials(String raw) {
		Map<String, String> out = new LinkedHashMap<>();
		if (raw == null) return out;
		for (String line : raw.split("\n")) {
			int i = line.indexOf('\t');
			if (i > 0) out.put(line.substring(0, i), line.substring(i + 1));
		}
		return out;
	}
}
