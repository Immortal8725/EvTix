package za.vula.api.blog;

import java.io.IOException;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;
import za.vula.api.common.ApiException;
import za.vula.api.media.ImageProcessor;

/**
 * Public reading lives under /api/v1/blog (listed in HttpAccess.PUBLIC_GET).
 * Writing lives under /api/v1/blog-admin and /api/v1/super/blog-writers; BlogService checks the role in the database each time.
 */
@RestController("azantixBlogController")
@RequestMapping("/api/v1")
public class BlogController {
	private final BlogService blog;

	public BlogController(BlogService blog) {
		this.blog = blog;
	}

	@GetMapping("/blog")
	public Map<String, Object> list(@RequestParam(required = false) String tag, @RequestParam(required = false) Integer page,
			@RequestParam(required = false) Integer size) {
		return blog.list(tag, page, size);
	}

	@GetMapping("/blog/sitemap")
	public List<Map<String, Object>> sitemap() {
		return blog.sitemap();
	}

	@GetMapping("/blog/posts/{slug}")
	public Map<String, Object> post(@PathVariable String slug) {
		return blog.bySlug(slug);
	}

	@GetMapping("/blog-admin/me")
	public Map<String, Object> me() {
		return Map.of("canWrite", blog.isWriter());
	}

	@GetMapping("/blog-admin/posts")
	public List<Map<String, Object>> mine() {
		return blog.mine();
	}

	@GetMapping("/blog-admin/posts/{id}")
	public Map<String, Object> get(@PathVariable UUID id) {
		return blog.get(id);
	}

	@PostMapping("/blog-admin/posts")
	public Map<String, Object> create(@RequestBody Map<String, Object> body) {
		return blog.create(body);
	}

	@PutMapping("/blog-admin/posts/{id}")
	public Map<String, Object> update(@PathVariable UUID id, @RequestBody Map<String, Object> body) {
		return blog.update(id, body);
	}

	@PostMapping("/blog-admin/posts/{id}/publish")
	public Map<String, Object> publish(@PathVariable UUID id) {
		return blog.publish(id, true);
	}

	@PostMapping("/blog-admin/posts/{id}/unpublish")
	public Map<String, Object> unpublish(@PathVariable UUID id) {
		return blog.publish(id, false);
	}

	@DeleteMapping("/blog-admin/posts/{id}")
	public Map<String, Object> delete(@PathVariable UUID id) {
		return blog.delete(id);
	}

	@PostMapping(value = "/blog-admin/cover", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
	public Map<String, Object> cover(@RequestParam("file") MultipartFile file) {
		if (file == null || file.isEmpty()) throw ApiException.bad("Choose a photo to upload");
		if (file.getSize() > ImageProcessor.POSTER_MAX_BYTES) throw ApiException.bad("Photos must be " + (ImageProcessor.POSTER_MAX_BYTES / (1024 * 1024)) + " MB or smaller");
		try {
			return blog.uploadCover(file.getBytes());
		} catch (IOException ex) {
			throw ApiException.bad("That photo could not be read");
		}
	}

	@GetMapping("/super/blog-writers")
	public List<Map<String, Object>> writers() {
		return blog.writers();
	}

	@PostMapping("/super/blog-writers")
	public Map<String, Object> grant(@RequestBody Map<String, Object> body) {
		return blog.grant(body == null || body.get("phone") == null ? null : body.get("phone").toString(), true);
	}

	@DeleteMapping("/super/blog-writers")
	public Map<String, Object> revoke(@RequestParam String phone) {
		return blog.grant(phone, false);
	}
}
