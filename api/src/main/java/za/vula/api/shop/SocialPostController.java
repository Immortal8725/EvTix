package za.vula.api.shop;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import za.vula.api.security.AuthUser;

@RestController
@RequestMapping({"/api/v1/posts", "/api/v1/social/posts"})
public class SocialPostController {
	private final SocialPostService posts;
	private final PostEngagementService engagement;

	public SocialPostController(SocialPostService posts, PostEngagementService engagement) {
		this.posts = posts;
		this.engagement = engagement;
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

	@PostMapping("/repost")
	public Map<String, Object> repost(@RequestBody SocialPostService.RepostRequest req) {
		AuthUser user = AuthUser.current();
		return posts.repost(user.id(), user.role(), req);
	}

	@PostMapping("/{id}/repost")
	public Map<String, Object> repostById(
			@PathVariable UUID id,
			@RequestBody(required = false) SocialPostService.RepostRequest body) {
		AuthUser user = AuthUser.current();
		SocialPostService.RepostRequest merged = new SocialPostService.RepostRequest(
				id,
				null,
				null,
				body == null ? null : body.caption(),
				body == null ? null : body.postAs(),
				body == null ? null : body.asShopId(),
				body == null ? null : body.audience(),
				body == null ? null : body.audienceUserIds());
		return posts.repost(user.id(), user.role(), merged);
	}

	/** Backwards compatible: the old heart button behaves exactly like reacting with HEART. */
	@PostMapping("/{id}/like")
	public Map<String, Object> toggleLike(@PathVariable UUID id) {
		AuthUser user = PostEngagementService.requireMember();
		return engagement.react(user.id(), id, "HEART");
	}

	@PostMapping("/{id}/react")
	public Map<String, Object> react(
			@PathVariable UUID id,
			@RequestBody(required = false) PostEngagementService.ReactRequest req) {
		AuthUser user = PostEngagementService.requireMember();
		return engagement.react(user.id(), id, req == null ? null : req.emoji());
	}

	@GetMapping("/{id}/comments")
	public Map<String, Object> comments(@PathVariable UUID id) {
		return engagement.listComments(id, AuthUser.optional().orElse(null));
	}

	@PostMapping("/{id}/comments")
	public Map<String, Object> addComment(
			@PathVariable UUID id,
			@RequestBody(required = false) PostEngagementService.CommentRequest req) {
		AuthUser user = PostEngagementService.requireMember();
		return engagement.addComment(user, id, req == null ? null : req.body());
	}

	@DeleteMapping("/{id}/comments/{commentId}")
	public Map<String, Object> deleteComment(@PathVariable UUID id, @PathVariable UUID commentId) {
		AuthUser user = PostEngagementService.requireMember();
		return engagement.deleteComment(user, id, commentId);
	}
}
