package za.vula.api.media;

import java.io.IOException;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;
import za.vula.api.common.ApiException;
import za.vula.api.follow.WallRules;
import za.vula.api.security.AuthUser;
import za.vula.api.shop.PostEngagementService;
import za.vula.api.shop.PostVideoRules;

/**
 * Short videos (MP4, MOV/QuickTime including iPhone HEVC, or WebM; up to 50 MB and 90 seconds) for regular social posts.
 * Uses the same validation as profile wall video uploads and the same durable object store
 * (Supabase Storage in production, the database fallback otherwise).
 */
@RestController
@RequestMapping("/api/v1/uploads")
public class VideoUploadController {
	private final ImageStore store;

	public VideoUploadController(ImageStore store) {
		this.store = store;
	}

	@PostMapping(value = "/video", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
	public Map<String, Object> uploadVideo(
			@RequestParam(value = "file", required = false) MultipartFile file,
			@RequestParam(value = "video", required = false) MultipartFile video,
			@RequestParam(value = "durationSeconds", required = false) Integer claimedSeconds) throws IOException {
		AuthUser user = PostEngagementService.requireMember();
		MultipartFile part = file != null && !file.isEmpty() ? file : video;
		if (part == null || part.isEmpty()) throw ApiException.bad("Choose a video to upload");
		if (part.getSize() > PostVideoRules.MAX_BYTES) {
			throw ApiException.bad("That video is too big. Videos can be at most " + PostVideoRules.MAX_MB + " MB and " + PostVideoRules.MAX_SECONDS + " seconds.");
		}
		byte[] bytes = part.getBytes();
		String type = WallRules.videoType(bytes, bytes.length);
		boolean quickTime = WallRules.isQuickTime(bytes);
		Integer parsed = "video/mp4".equals(type) ? WallRules.mp4Seconds(bytes) : null;
		int seconds = PostVideoRules.requireDuration(parsed, claimedSeconds);
		String ext = quickTime ? ".mov" : "video/mp4".equals(type) ? ".mp4" : ".webm";
		String key = "posts/video/" + user.id() + "/" + UUID.randomUUID() + ext;
		try {
			store.put(key, bytes, quickTime ? "video/quicktime" : type);
		} catch (ApiException ex) {
			// The shared store reports failures as photo errors; say video here.
			throw ApiException.bad("The video could not be stored. Please try again in a moment.");
		}
		String url = store.url(key);
		int i = url == null ? -1 : url.indexOf("/api/v1/media/");
		if (url != null && !url.startsWith("https://") && i >= 0) url = url.substring(i);
		Map<String, Object> out = new LinkedHashMap<>();
		out.put("url", url);
		out.put("durationSec", seconds);
		out.put("contentType", quickTime ? "video/quicktime" : type);
		return out;
	}
}
