package za.vula.api.shop;

import java.net.URI;
import java.util.Locale;
import za.vula.api.common.ApiException;

/** Short videos on regular social posts: only videos uploaded through /api/v1/uploads/video, at most 60 seconds. */
public final class PostVideoRules {
	private PostVideoRules() {}

	public static final int MAX_SECONDS = 60;
	static final String KEY_PREFIX = "posts/video/";

	/**
	 * Accepts the URL returned by the video upload endpoint: an https Supabase Storage URL whose object key is
	 * under posts/video/, or the database-fallback path /api/v1/media/posts/video/... Both must end in .mp4 or .webm.
	 */
	public static String cleanVideoUrl(String raw) {
		if (raw == null || raw.isBlank()) return null;
		String s = raw.trim();
		if (s.length() > 1000 || s.contains("..") || s.chars().anyMatch(Character::isWhitespace)) {
			throw ApiException.bad("That video link is not valid. Upload the video again.");
		}
		String lower = s.toLowerCase(Locale.ROOT);
		if (!(lower.endsWith(".mp4") || lower.endsWith(".webm"))) {
			throw ApiException.bad("Videos must be MP4 or WebM.");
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

	public static Integer cleanDuration(String videoUrl, Integer seconds) {
		if (videoUrl == null) return null;
		if (seconds == null) return null;
		if (seconds <= 0) throw ApiException.bad("Could not read the video length. Trim it to 60 seconds and try again.");
		if (seconds > MAX_SECONDS) throw ApiException.bad("Videos can be at most 60 seconds");
		return seconds;
	}
}
