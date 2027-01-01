package za.vula.api.follow;

import java.net.URI;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import za.vula.api.common.ApiException;

/**
 * One-way profile wall. Embeds are parsed to a provider and id and re-built as privacy-friendly embed URLs,
 * so the stored link can never point anywhere else. Uploads are mp4 or webm, at most 60 s and 50 MB.
 */
public final class WallRules {
	private WallRules() {}

	public static final long MAX_BYTES = 50L * 1024 * 1024;
	public static final long MAX_POSTER_BYTES = 2L * 1024 * 1024;
	public static final int MAX_SECONDS = 60;
	public static final int MAX_CAPTION = 280;
	public static final Set<String> VIDEO_TYPES = Set.of("video/mp4", "video/webm");
	public static final Set<String> REPORT_REASONS = Set.of("spam", "abuse", "nudity", "violence", "copyright", "scam", "other");
	/** Hidden automatically after this many reports, pending admin review. */
	public static final int AUTO_HIDE_REPORTS = 5;

	public record Embed(String source, String id) {
		public String embedUrl() {
			return switch (source) {
				case "youtube" -> "https://www.youtube-nocookie.com/embed/" + id;
				case "tiktok" -> "https://www.tiktok.com/player/v1/" + id;
				case "instagram" -> "https://www.instagram.com/reel/" + id + "/embed";
				default -> throw new IllegalStateException(source);
			};
		}

		public String watchUrl() {
			return switch (source) {
				case "youtube" -> "https://www.youtube.com/watch?v=" + id;
				case "tiktok" -> "https://www.tiktok.com/video/" + id;
				case "instagram" -> "https://www.instagram.com/reel/" + id + "/";
				default -> throw new IllegalStateException(source);
			};
		}
	}

	private static final Pattern YT_ID = Pattern.compile("[A-Za-z0-9_-]{11}");
	private static final Pattern TT_PATH = Pattern.compile("^/(?:@[A-Za-z0-9._]{1,40}/video|video|embed/v2|player/v1)/(\\d{8,25})/?$");
	private static final Pattern IG_PATH = Pattern.compile("^/(?:[A-Za-z0-9._]{1,40}/)?(?:reel|reels|p|tv)/([A-Za-z0-9_-]{5,40})/?(?:embed/?)?$");

	public static Embed parseEmbed(String raw) {
		URI uri;
		try {
			uri = URI.create(raw == null ? "" : raw.trim());
		} catch (IllegalArgumentException e) {
			throw ApiException.bad("Paste a YouTube, TikTok or Instagram video link");
		}
		if (!"https".equalsIgnoreCase(uri.getScheme()) || uri.getHost() == null || uri.getUserInfo() != null
				|| (uri.getPort() != -1 && uri.getPort() != 443)) {
			throw ApiException.bad("Paste a YouTube, TikTok or Instagram video link");
		}
		String host = uri.getHost().toLowerCase(Locale.ROOT);
		String path = uri.getPath() == null ? "" : uri.getPath();
		switch (host) {
			case "youtu.be" -> {
				return yt(path.replaceFirst("^/", "").replaceFirst("/$", ""));
			}
			case "youtube.com", "www.youtube.com", "m.youtube.com", "www.youtube-nocookie.com" -> {
				if ("/watch".equals(path)) return yt(query(uri.getRawQuery(), "v"));
				Matcher m = Pattern.compile("^/(?:shorts|embed|live)/([^/]+)/?$").matcher(path);
				if (m.matches()) return yt(m.group(1));
			}
			case "tiktok.com", "www.tiktok.com", "m.tiktok.com" -> {
				Matcher m = TT_PATH.matcher(path);
				if (m.matches()) return new Embed("tiktok", m.group(1));
				throw ApiException.bad("Use the full TikTok video link (tiktok.com/@name/video/…), not a short vm.tiktok link");
			}
			case "instagram.com", "www.instagram.com" -> {
				Matcher m = IG_PATH.matcher(path);
				if (m.matches()) return new Embed("instagram", m.group(1));
			}
			default -> {}
		}
		throw ApiException.bad("Only YouTube, TikTok and Instagram video links can be added");
	}

	private static Embed yt(String id) {
		if (id == null || !YT_ID.matcher(id).matches()) throw ApiException.bad("That YouTube link has no video in it");
		return new Embed("youtube", id);
	}

	private static String query(String q, String key) {
		if (q == null) return null;
		for (String part : q.split("&")) {
			int i = part.indexOf('=');
			if (i > 0 && part.substring(0, i).equals(key)) return part.substring(i + 1);
		}
		return null;
	}

	public static String caption(String raw) {
		if (raw == null) return null;
		String c = raw.replaceAll("[\\p{Cntrl}&&[^\\n]]", "").trim();
		if (c.isEmpty()) return null;
		if (c.length() > MAX_CAPTION) throw ApiException.bad("Keep the caption under " + MAX_CAPTION + " characters");
		return c;
	}

	public static String updateText(Object raw) {
		String text = raw instanceof String value ? caption(value) : null;
		if (text == null) throw ApiException.bad("Write an update before posting");
		return text;
	}

	/** Checks the upload by its bytes, not by what the browser says. Returns the content type. */
	public static String videoType(byte[] head, long size) {
		if (size <= 0) throw ApiException.bad("Choose a video");
		if (size > MAX_BYTES) throw ApiException.bad("Videos can be at most 50 MB");
		if (head.length >= 12 && head[4] == 'f' && head[5] == 't' && head[6] == 'y' && head[7] == 'p') return "video/mp4";
		if (head.length >= 4 && (head[0] & 0xff) == 0x1A && (head[1] & 0xff) == 0x45 && (head[2] & 0xff) == 0xDF
				&& (head[3] & 0xff) == 0xA3) return "video/webm";
		throw ApiException.bad("Upload an MP4 or WebM video");
	}

	/** iPhone recordings are QuickTime (.mov, brand "qt  "); they share the MP4 box structure. */
	public static boolean isQuickTime(byte[] head) {
		return head.length >= 12 && head[4] == 'f' && head[5] == 't' && head[6] == 'y' && head[7] == 'p'
				&& head[8] == 'q' && head[9] == 't';
	}

	/**
	 * Duration from the mp4 'mvhd' box, in seconds (rounded up). Null when it cannot be read (then the client
	 * value is used, and still capped). WebM duration is not parsed here.
	 */
	public static Integer mp4Seconds(byte[] b) {
		for (int i = 4; i + 32 < b.length; i++) {
			if (b[i] == 'm' && b[i + 1] == 'v' && b[i + 2] == 'h' && b[i + 3] == 'd') {
				int version = b[i + 4] & 0xff;
				long timescale, duration;
				if (version == 1) {
					if (i + 40 > b.length) return null;
					timescale = u32(b, i + 24);
					duration = u64(b, i + 28);
				} else {
					timescale = u32(b, i + 16);
					duration = u32(b, i + 20);
				}
				if (timescale <= 0) return null;
				return (int) Math.ceil(duration / (double) timescale);
			}
		}
		return null;
	}

	public static int requireDuration(Integer parsed, Integer claimed) {
		Integer s = parsed != null ? parsed : claimed;
		if (s == null || s <= 0) throw ApiException.bad("Could not read the video length. Trim it to 60 seconds and try again.");
		if (s > MAX_SECONDS) throw ApiException.bad("Videos can be at most 60 seconds");
		return s;
	}

	private static long u32(byte[] b, int o) {
		return ((b[o] & 0xffL) << 24) | ((b[o + 1] & 0xffL) << 16) | ((b[o + 2] & 0xffL) << 8) | (b[o + 3] & 0xffL);
	}

	private static long u64(byte[] b, int o) {
		return (u32(b, o) << 32) | u32(b, o + 4);
	}

	public static String reportReason(String raw) {
		String r = raw == null ? "" : raw.trim().toLowerCase(Locale.ROOT);
		if (!REPORT_REASONS.contains(r)) throw ApiException.bad("Choose why you are reporting this video");
		return r;
	}
}
