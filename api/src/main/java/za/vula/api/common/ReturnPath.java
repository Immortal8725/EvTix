package za.vula.api.common;

import java.util.Locale;

/** Sign-in may return only to a same-origin path. Anything else goes home. */
public final class ReturnPath {
	private ReturnPath() {}

	public static String safe(String next) {
		if (next == null) {
			return "/";
		}
		String path = next.trim();
		if (path.isEmpty() || path.length() > 512) {
			return "/";
		}
		if (!path.startsWith("/") || path.startsWith("//") || path.startsWith("/\\")) {
			return "/";
		}
		String lower = path.toLowerCase(Locale.ROOT);
		if (lower.contains("\\") || lower.contains("://") || lower.contains("javascript:") || lower.contains("data:")
				|| lower.contains("%2f%2f") || lower.contains("%5c") || lower.contains("%2f%5c") || lower.contains("@")) {
			return "/";
		}
		return path;
	}
}
