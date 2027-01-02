package za.vula.api.shop;

import java.util.Map;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import za.vula.api.security.AuthUser;

/** For You / Following feed, Not interested feedback, and interaction logging. */
@RestController
public class FeedController {
	private final FeedRankingService feed;

	public FeedController(FeedRankingService feed) {
		this.feed = feed;
	}

	@GetMapping("/api/v1/posts/feed")
	public Map<String, Object> rankedFeed(
			@RequestParam(required = false) String mode,
			@RequestParam(required = false) String city,
			@RequestParam(required = false) String role,
			@RequestParam(required = false) Integer limit,
			@RequestParam(defaultValue = "false") boolean all,
			@RequestParam(required = false) String scope,
			@RequestParam(required = false) Double lat,
			@RequestParam(required = false) Double lng,
			@RequestParam(required = false) Double radiusKm) {
		UUID viewerId = AuthUser.optional().map(AuthUser::id).orElse(null);
		return feed.feed(viewerId, mode, city, role, limit, all, scope, lat, lng, radiusKm);
	}

	@PostMapping("/api/v1/posts/{id}/feedback")
	public Map<String, Object> feedback(
			@PathVariable UUID id,
			@RequestBody(required = false) FeedRankingService.FeedbackRequest req) {
		AuthUser user = PostEngagementService.requireMember();
		return feed.feedback(user.id(), id, req == null ? null : req.action());
	}

	@PostMapping("/api/v1/feed/interactions")
	public Map<String, Object> interaction(@RequestBody(required = false) FeedRankingService.InteractionRequest req) {
		return feed.logInteraction(AuthUser.optional().orElse(null), req);
	}
}
