package za.vula.api.social;

import java.util.Map;
import java.util.UUID;
import org.springframework.web.bind.annotation.*;
import za.vula.api.common.ApiException;
import za.vula.api.security.AuthUser;

@RestController
@RequestMapping("/api/v1")
public class CommunityController {
	private final CommunityService communities;
	private final SocialService social;

	public CommunityController(CommunityService communities, SocialService social) {
		this.communities = communities;
		this.social = social;
	}

	private static UUID viewerId() {
		return AuthUser.optional().filter(u -> u.staffId() == null).map(AuthUser::id).orElse(null);
	}

	private static UUID actorId() {
		UUID id = viewerId();
		if (id == null) throw ApiException.unauthorized("Sign in with your own Azantix account");
		return id;
	}

	@GetMapping("/communities")
	public Map<String, Object> list(
			@RequestParam(name = "category", defaultValue = "") String category,
			@RequestParam(name = "q", defaultValue = "") String q) {
		return communities.listCommunities(category, q, viewerId());
	}

	@PostMapping("/communities")
	public Map<String, Object> create(@RequestBody CommunityService.CreateCommunityRequest req) {
		return communities.createCommunity(actorId(), req);
	}

	@GetMapping("/communities/{slug}")
	public Map<String, Object> detail(@PathVariable String slug) {
		return communities.getCommunity(slug, viewerId());
	}

	@PostMapping("/communities/{slug}/join")
	public Map<String, Object> join(@PathVariable String slug) {
		return communities.join(actorId(), slug);
	}

	@DeleteMapping("/communities/{slug}/join")
	public Map<String, Object> leave(@PathVariable String slug) {
		return communities.leave(actorId(), slug);
	}

	@GetMapping("/communities/{slug}/posts")
	public Map<String, Object> posts(@PathVariable String slug) {
		return communities.listPosts(slug, viewerId());
	}

	@PostMapping("/communities/{slug}/posts")
	public Map<String, Object> post(@PathVariable String slug, @RequestBody CommunityService.CreatePostRequest req) {
		return communities.createPost(actorId(), slug, req);
	}

	@GetMapping("/me/close-friends")
	public Map<String, Object> closeFriends() {
		return communities.closeFriends(actorId());
	}

	@PostMapping("/me/close-friends")
	public Map<String, Object> addCloseFriend(@RequestBody CommunityService.CloseFriendRequest req) {
		return communities.addCloseFriend(actorId(), req);
	}

	@DeleteMapping("/me/close-friends/{friendId}")
	public Map<String, Object> removeCloseFriend(@PathVariable UUID friendId) {
		return communities.removeCloseFriend(actorId(), friendId);
	}

	@GetMapping("/me/social-notifications")
	public Map<String, Object> socialNotifications() {
		return social.socialNotifications(actorId());
	}
}
