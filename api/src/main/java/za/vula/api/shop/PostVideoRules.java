package za.vula.api.shop;

import java.net.URI;
import java.util.Locale;
import za.vula.api.common.ApiException;

/** Short videos on regular social posts: only videos uploaded through /api/v1/uploads/video, at most 90 seconds and 50 MB. */
public final class PostVideoRules {
	private PostVideoRules() {}

	public static final int MAX_SECONDS = 90;
	public static final int MAX_MB = 50;
	public static final long MAX_BYTES = MAX_MB * 1024L * 1024L;
	static final String KEY_PREFIX = "posts/video/";

	/**
	 * Accepts the URL returned by the video upload endpoint: an https Supabase Storage URL whose object key is
	 * under posts/video/, or the database-fallback path /api/v1/media/posts/video/... They must end in .mp4, .mov or .webm.
	 */
	public static String cleanVideoUrl(String raw) {
		if (raw == null || raw.isBlank()) return null;
		String s = raw.trim();
		if (s.length() > 1000 || s.contains("..") || s.chars().anyMatch(Character::isWhitespace)) {
			throw ApiException.bad("That video link is not valid. Upload the video again.");
		}
		String lower = s.toLowerCase(Locale.ROOT);
		if (!(lower.endsWith(".mp4") || lower.endsWith(".mov") || lower.endsWith(".webm"))) {
			throw ApiException.bad("Videos must be MP4, MOV or WebM.");
		}
		if (s.startsWith("/api/v1/media/" + KEY_PREFIX)) return s;
		if (lower.startsWith("https://")) {
			try {
				URI uri = URI.create(s);
				String path = uri.getPath() == null ? "" : uri.getPath();
				if (uri.getHost() != null && path.contains("/storage/v1/object/public/") && path.contains("/" + KEY_PREFIX)) {
					return s;
				}
			} catch (IllegalArgumentException ignored) {
				// fall through to the error below
			}
		}
		throw ApiException.bad("That video link is not valid. Upload the video again.");
	}

	/** Like the wall check, but with the longer limit for regular posts. */
	public static int requireDuration(Integer parsed, Integer claimed) {
		Integer s = parsed != null ? parsed : claimed;
		if (s == null || s <= 0) throw ApiException.bad("Could not read the video length. Trim it to " + MAX_SECONDS + " seconds and try again.");
		if (s > MAX_SECONDS) throw ApiException.bad("That video is too long. Videos can be at most " + MAX_SECONDS + " seconds.");
		return s;
	}

	public static Integer cleanDuration(String videoUrl, Integer seconds) {
		if (videoUrl == null) return null;
		if (seconds == null) return null;
		if (seconds <= 0) throw ApiException.bad("Could not read the video length. Trim it to " + MAX_SECONDS + " seconds and try again.");
		if (seconds > MAX_SECONDS) throw ApiException.bad("That video is too long. Videos can be at most " + MAX_SECONDS + " seconds.");
		return seconds;
	}
}
