package za.vula.api.shop;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import za.vula.api.security.AuthUser;

@RestController
@RequestMapping("/api/v1/posts")
public class SocialPostController {
	private final SocialPostService posts;

	public SocialPostController(SocialPostService posts) {
		this.posts = posts;
	}

	@GetMapping
	public Map<String, Object> list(
			@RequestParam(required = false) String city,
			@RequestParam(required = false) UUID shopId,
			@RequestParam(required = false) String role) {
		UUID viewerId = AuthUser.optional().map(AuthUser::id).orElse(null);
		List<Map<String, Object>> items = posts.listPosts(viewerId, city, shopId, role);
		return Map.of("posts", items, "total", items.size());
	}

	@PostMapping
	public Map<String, Object> create(@RequestBody SocialPostService.CreatePostRequest req) {
		AuthUser user = AuthUser.current();
		return posts.createPost(user.id(), user.role(), req);
	}

	@PostMapping("/{id}/like")
	public Map<String, Object> toggleLike(@PathVariable UUID id) {
		AuthUser user = AuthUser.current();
		return posts.toggleLike(user.id(), id);
	}
}
