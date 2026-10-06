package za.vula.api.organiser;

import java.net.URI;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/** Which websites may frame an event shop. Unlisted origins are refused. */
public final class EmbedPolicy {
	private EmbedPolicy() {}

	public static String normalize(String raw) {
		if (raw == null || raw.isBlank()) {
			return null;
		}
		String trimmed = raw.trim();
		try {
			URI uri = URI.create(trimmed.contains("://") ? trimmed : "");
			if (uri.getScheme() == null || uri.getHost() == null) {
				return null;
			}
			String scheme = uri.getScheme().toLowerCase(Locale.ROOT);
			if (!"https".equals(scheme) && !"http".equals(scheme)) {
				return null;
			}
			String host = uri.getHost().toLowerCase(Locale.ROOT);
			int port = uri.getPort();
			boolean defaultPort = port < 0 || ("https".equals(scheme) && port == 443) || ("http".equals(scheme) && port == 80);
			return defaultPort ? scheme + "://" + host : scheme + "://" + host + ":" + port;
		} catch (IllegalArgumentException ex) {
			return null;
		}
	}

	public static List<String> normalizeAll(List<String> raw) {
		List<String> out = new ArrayList<>();
		if (raw == null) {
			return out;
		}
		for (String item : raw) {
			String origin = normalize(item);
			if (origin != null && !out.contains(origin)) {
				out.add(origin);
			}
		}
		return out;
	}

	public static boolean allowed(String requestOrigin, List<String> listed) {
		String origin = normalize(requestOrigin);
		if (origin == null || listed == null || listed.isEmpty()) {
			return false;
		}
		for (String item : listed) {
			if (origin.equals(normalize(item))) {
				return true;
			}
		}
		return false;
	}

	public static String requestOrigin(String originHeader, String referer, String parent) {
		String fromParent = normalize(parent);
		if (fromParent != null) {
			return fromParent;
		}
		String fromOrigin = normalize(originHeader);
		if (fromOrigin != null) {
			return fromOrigin;
		}
		return normalize(referer);
	}

	public static String frameAncestors(List<String> listed) {
		StringBuilder sb = new StringBuilder("'self'");
		if (listed != null) {
			for (String item : listed) {
				String origin = normalize(item);
				if (origin != null) {
					sb.append(' ').append(origin);
				}
			}
		}
		return sb.toString();
	}

	public static String iframe(String webOrigin, String slug) {
		String src = trim(webOrigin) + "/embed/" + slug;
		return "<iframe src=\"" + src + "\" title=\"Azantix tickets\" style=\"width:100%;min-height:720px;border:0\"></iframe>";
	}

	public static String script(String webOrigin, String slug) {
		String src = trim(webOrigin) + "/embed.js";
		return "<script src=\"" + src + "\" data-event=\"" + slug + "\"></script>";
	}

	private static String trim(String webOrigin) {
		if (webOrigin == null) {
			return "";
		}
		return webOrigin.endsWith("/") ? webOrigin.substring(0, webOrigin.length() - 1) : webOrigin;
	}
}
