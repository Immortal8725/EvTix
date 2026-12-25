package za.vula.api.engagement;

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
@RequestMapping("/api/v1/events")
public class EventEngagementController {
	private final EventEngagementService engagement;

	public EventEngagementController(EventEngagementService engagement) {
		this.engagement = engagement;
	}

	/** Public counts; the viewer's own liked/saved/going flags are included when signed in. */
	@GetMapping("/engagements")
	public Map<String, Object> batch(@RequestParam(required = false) String ids) {
		return engagement.batch(EventEngagementRules.parseIds(ids), AuthUser.optional().orElse(null));
	}

	@PostMapping("/{eventId}/engage")
	public Map<String, Object> engage(@PathVariable UUID eventId,
			@RequestBody(required = false) EventEngagementService.EngageRequest req) {
		AuthUser user = EventEngagementService.requireMember();
		return engagement.toggle(user.id(), eventId, req == null ? null : req.kind());
	}

	@GetMapping("/{eventId}/comments")
	public Map<String, Object> comments(@PathVariable UUID eventId) {
		return engagement.listComments(eventId, AuthUser.optional().orElse(null));
	}

	@PostMapping("/{eventId}/comments")
	public Map<String, Object> addComment(@PathVariable UUID eventId,
			@RequestBody(required = false) EventEngagementService.CommentRequest req) {
		AuthUser user = EventEngagementService.requireMember();
		return engagement.addComment(user, eventId, req == null ? null : req.body());
	}

	@DeleteMapping("/{eventId}/comments/{commentId}")
	public Map<String, Object> deleteComment(@PathVariable UUID eventId, @PathVariable UUID commentId) {
		AuthUser user = EventEngagementService.requireMember();
		return engagement.deleteComment(user, eventId, commentId);
	}
}
