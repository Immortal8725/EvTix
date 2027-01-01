package za.vula.api.media;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import za.vula.api.common.ApiException;
import za.vula.api.follow.WallRules;
import za.vula.api.shop.PostEngagementService;
import za.vula.api.shop.PostVideoRules;

/**
 * Direct-to-storage video uploads for posts. The browser asks for a signed upload token, then sends the
 * video straight to Supabase Storage (TUS resumable, 6 MB chunks) so the bytes never pass through the
 * web host. Afterwards the browser calls /video/complete, which checks the stored bytes (type, size and
 * length) before the video can be attached to a post.
 */
@RestController
@RequestMapping("/api/v1/uploads")
public class VideoDirectUploadController {
	private final String supabaseUrl;
	private final String serviceKey;
	private final String bucket;
	private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();

	public VideoDirectUploadController(
			@Value("${vula.media.supabase-url:}") String supabaseUrl,
			@Value("${vula.media.supabase-service-key:}") String serviceKey,
			@Value("${vula.media.bucket:azantix-media}") String bucket) {
		this.supabaseUrl = supabaseUrl == null ? "" : supabaseUrl.replaceAll("/+$", "");
		this.serviceKey = serviceKey == null ? "" : serviceKey;
		this.bucket = bucket;
	}

	private boolean directEnabled() {
		return !supabaseUrl.isBlank() && !serviceKey.isBlank();
	}

	public record SignRequest(String fileName, String contentType, Long size, Integer durationSeconds) {}

	public record CompleteRequest(String path, Integer durationSeconds) {}

	@PostMapping("/video/sign")
	public Map<String, Object> sign(@RequestBody SignRequest req) {
		var user = PostEngagementService.requireMember();
		Map<String, Object> out = new LinkedHashMap<>();
		if (!directEnabled()) {
			// Local development without Supabase: the browser falls back to the multipart upload through the API.
			out.put("direct", false);
			return out;
		}
		if (req == null || req.size() == null || req.size() <= 0) throw ApiException.bad("Choose a video to upload");
		if (req.size() > PostVideoRules.MAX_BYTES) {
			throw ApiException.bad("That video is too big. Videos can be at most " + PostVideoRules.MAX_MB + " MB and " + PostVideoRules.MAX_SECONDS + " seconds.");
		}
		if (req.durationSeconds() != null && req.durationSeconds() > PostVideoRules.MAX_SECONDS) {
			throw ApiException.bad("That video is too long. Videos can be at most " + PostVideoRules.MAX_SECONDS + " seconds.");
		}
		String ext = extensionFor(req.fileName(), req.contentType());
		String key = "posts/video/" + user.id() + "/" + UUID.randomUUID() + ext;
		String[] signed = signedUpload(key);
		String token = signed[0];
		out.put("direct", true);
		out.put("bucket", bucket);
		out.put("path", key);
		out.put("token", token);
		out.put("signedUrl", signed[1]);
		out.put("resumableEndpoint", supabaseUrl + "/storage/v1/upload/resumable");
		out.put("publicUrl", supabaseUrl + "/storage/v1/object/public/" + bucket + "/" + key);
		out.put("chunkSize", 6 * 1024 * 1024);
		return out;
	}

	/** Checks a video the browser uploaded straight to storage. Only the uploader's own folder is accepted. */
	@PostMapping("/video/complete")
	public Map<String, Object> complete(@RequestBody CompleteRequest req) {
		var user = PostEngagementService.requireMember();
		if (!directEnabled()) throw ApiException.bad("Direct uploads are not available.");
		String path = req == null || req.path() == null ? "" : req.path().trim();
		String prefix = "posts/video/" + user.id() + "/";
		if (!path.startsWith(prefix) || path.contains("..") || !path.substring(prefix.length()).matches("[0-9a-f-]{36}\\.(mp4|mov|webm)")) {
			throw ApiException.bad("That video link is not valid. Upload the video again.");
		}
		byte[] bytes = download(path);
		if (bytes == null) throw ApiException.bad("The video did not finish uploading. Please try again.");
		String type;
		int seconds;
		try {
			if (bytes.length > PostVideoRules.MAX_BYTES) {
				throw ApiException.bad("That video is too big. Videos can be at most " + PostVideoRules.MAX_MB + " MB and " + PostVideoRules.MAX_SECONDS + " seconds.");
			}
			type = WallRules.videoType(bytes, bytes.length);
			boolean quickTime = WallRules.isQuickTime(bytes);
			Integer parsed = "video/mp4".equals(type) ? WallRules.mp4Seconds(bytes) : null;
			seconds = PostVideoRules.requireDuration(parsed, req.durationSeconds());
			if (quickTime) type = "video/quicktime";
		} catch (ApiException ex) {
			delete(path);
			throw ex;
		}
		Map<String, Object> out = new LinkedHashMap<>();
		out.put("url", supabaseUrl + "/storage/v1/object/public/" + bucket + "/" + path);
		out.put("durationSec", seconds);
		out.put("contentType", type);
		return out;
	}

	static String extensionFor(String fileName, String contentType) {
		String name = fileName == null ? "" : fileName.toLowerCase(Locale.ROOT);
		String type = contentType == null ? "" : contentType.toLowerCase(Locale.ROOT);
		if (name.endsWith(".webm") || type.equals("video/webm")) return ".webm";
		if (name.endsWith(".mov") || type.equals("video/quicktime") || type.equals("video/x-quicktime")) return ".mov";
		return ".mp4";
	}

	private HttpRequest.Builder req(String path) {
		return HttpRequest.newBuilder(URI.create(supabaseUrl + path)).timeout(Duration.ofSeconds(120))
				.header("Authorization", "Bearer " + serviceKey).header("apikey", serviceKey);
	}

	/** Returns {token, absolute signed upload URL}. The URL carries its own token, so the browser needs no API key. */
	private String[] signedUpload(String key) {
		try {
			HttpResponse<String> r = http.send(req("/storage/v1/object/upload/sign/" + bucket + "/" + key)
					.header("Content-Type", "application/json")
					.POST(HttpRequest.BodyPublishers.ofString("{}"))
					.build(), HttpResponse.BodyHandlers.ofString());
			if (r.statusCode() >= 300) throw ApiException.bad("Could not start the video upload. Please try again.");
			java.util.regex.Matcher m = java.util.regex.Pattern.compile("\"token\"\\s*:\\s*\"([^\"]+)\"").matcher(r.body());
			if (!m.find()) throw ApiException.bad("Could not start the video upload. Please try again.");
			java.util.regex.Matcher u = java.util.regex.Pattern.compile("\"url\"\\s*:\\s*\"([^\"]+)\"").matcher(r.body());
			String rel = u.find() ? u.group(1) : "/object/upload/sign/" + bucket + "/" + key + "?token=" + m.group(1);
			String absolute = rel.startsWith("http") ? rel : supabaseUrl + "/storage/v1" + (rel.startsWith("/") ? "" : "/") + rel;
			return new String[] {m.group(1), absolute};
		} catch (ApiException ex) {
			throw ex;
		} catch (Exception ex) {
			throw ApiException.bad("Could not start the video upload. Please try again.");
		}
	}

	private byte[] download(String key) {
		try {
			HttpResponse<byte[]> r = http.send(req("/storage/v1/object/" + bucket + "/" + key).GET().build(), HttpResponse.BodyHandlers.ofByteArray());
			return r.statusCode() >= 300 ? null : r.body();
		} catch (Exception ex) {
			throw ApiException.bad("Could not check the uploaded video. Please try again.");
		}
	}

	private void delete(String key) {
		try {
			http.send(req("/storage/v1/object/" + bucket + "/" + key).DELETE().build(), HttpResponse.BodyHandlers.discarding());
		} catch (Exception ignored) {
			// Best effort.
		}
	}
}
