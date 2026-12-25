package za.vula.api.media;

import jakarta.servlet.http.HttpServletRequest;
import java.io.IOException;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import za.vula.api.common.ApiException;

@RestController
@RequestMapping("/api/v1")
public class MediaController {
	private final MediaService media;
	private final MediaCleanup cleanup;

	public MediaController(MediaService media, MediaCleanup cleanup) {
		this.media = media;
		this.cleanup = cleanup;
	}

	private static byte[] bytes(MultipartFile file) {
		return bytes(file, ImageProcessor.MAX_BYTES);
	}

	private static byte[] bytes(MultipartFile file, int max) {
		if (file == null || file.isEmpty()) throw ApiException.bad("Choose a photo to upload");
		if (file.getSize() > max) throw ApiException.bad("Photos must be " + (max / (1024 * 1024)) + " MB or smaller");
		try {
			return file.getBytes();
		} catch (IOException ex) {
			throw ApiException.bad("That photo could not be read");
		}
	}

	@PostMapping(value = "/organizer/media/banner", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
	@PreAuthorize("hasAnyRole('ORGANIZER','ORGANISER','ADMIN')")
	public Map<String, Object> banner(@RequestParam("file") MultipartFile file) {
		return media.uploadBanner(bytes(file, ImageProcessor.POSTER_MAX_BYTES));
	}

	@PostMapping(value = "/organizer/events/{id}/banner", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
	@PreAuthorize("hasAnyRole('ORGANIZER','ORGANISER','ADMIN')")
	public Map<String, Object> eventBanner(@PathVariable UUID id, @RequestParam("file") MultipartFile file) {
		return media.uploadEventBanner(id, bytes(file, ImageProcessor.POSTER_MAX_BYTES));
	}

	@PostMapping(value = "/organizer/events/{id}/sessions/{sessionId}/banner", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
	@PreAuthorize("hasAnyRole('ORGANIZER','ORGANISER','ADMIN')")
	public Map<String, Object> sessionBanner(@PathVariable UUID id, @PathVariable UUID sessionId, @RequestParam("file") MultipartFile file) {
		return media.uploadSessionBanner(id, sessionId, bytes(file, ImageProcessor.POSTER_MAX_BYTES));
	}

	@DeleteMapping("/organizer/events/{id}/sessions/{sessionId}/banner")
	@PreAuthorize("hasAnyRole('ORGANIZER','ORGANISER','ADMIN')")
	public Map<String, Object> clearSessionBanner(@PathVariable UUID id, @PathVariable UUID sessionId) {
		return media.clearSessionBanner(id, sessionId);
	}

	@GetMapping("/events/{id}/gallery")
	public Map<String, Object> gallery(@PathVariable UUID id) {
		return media.gallery(id);
	}

	/** Organiser, admin, or booked photo/video crew; checked in the service against the event's data. */
	@PostMapping(value = "/events/{id}/gallery", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
	public Map<String, Object> addPhoto(@PathVariable UUID id, @RequestParam("file") MultipartFile file,
			@RequestParam(value = "caption", required = false) String caption) {
		return media.addPhoto(id, bytes(file), caption);
	}

	@DeleteMapping("/events/{id}/gallery/{photoId}")
	public Map<String, Object> removePhoto(@PathVariable UUID id, @PathVariable UUID photoId) {
		return media.removePhoto(id, photoId);
	}

	@PostMapping(value = "/crew/me/portfolio/photo", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
	@PreAuthorize("hasRole('CREW')")
	public Map<String, Object> portfolioPhoto(@RequestParam("file") MultipartFile file,
			@RequestParam(value = "caption", required = false) String caption) {
		return media.addPortfolioPhoto(bytes(file), caption);
	}

	/**
	 * Post, shop logo/cover and menu/service item photos from any signed-in member's phone gallery or files.
	 * Returns { url } to store in the post or shop. Door staff sign-ins are refused in the service.
	 */
	@PostMapping(value = "/uploads/image", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
	public Map<String, Object> uploadImage(@RequestParam("file") MultipartFile file) {
		return media.uploadPostImage(bytes(file, ImageProcessor.POSTER_MAX_BYTES));
	}

	@GetMapping("/media/**")
	public ResponseEntity<byte[]> read(HttpServletRequest req) {
		String key = req.getRequestURI().substring(req.getRequestURI().indexOf("/api/v1/media/") + "/api/v1/media/".length());
		String type = media.readContentType(key);
		return ResponseEntity.ok().contentType(MediaType.parseMediaType(type))
				.cacheControl(CacheControl.maxAge(365, TimeUnit.DAYS).cachePublic().immutable())
				.header("X-Content-Type-Options", "nosniff").body(media.read(key));
	}

	/** Super admin: see (dryRun=true, the default) or run the orphaned-image clean-up now. */
	@PostMapping("/super/media/cleanup")
	@PreAuthorize("hasRole('SUPER_ADMIN')")
	public Map<String, Object> cleanup(@RequestParam(defaultValue = "true") boolean dryRun) {
		return cleanup.run(dryRun);
	}
}
