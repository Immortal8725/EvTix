package za.vula.api.ratings;

import java.util.Map;
import java.util.UUID;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import za.vula.api.common.ApiException;
import za.vula.api.security.AuthUser;

/** Event ratings &amp; reviews, organiser rating badges and public RSVP gathering (church) ratings. */
@RestController
@RequestMapping("/api/v1")
public class EventRatingController {
	private final EventRatingService ratings;

	public EventRatingController(EventRatingService ratings) {
		this.ratings = ratings;
	}

	private static UUID viewerId() {
		return AuthUser.optional().filter(u -> u.staffId() == null).map(AuthUser::id).orElse(null);
	}

	private static UUID memberId() {
		return AuthUser.optional().filter(u -> u.staffId() == null).map(AuthUser::id)
				.orElseThrow(() -> ApiException.unauthorized("Sign in with your own Azantix account to rate"));
	}

	@GetMapping("/events/{id}/ratings")
	public Map<String, Object> eventRatings(@PathVariable String id) {
		return ratings.eventRatings(id, viewerId());
	}

	@PostMapping("/events/{id}/ratings")
	public Map<String, Object> rateEvent(@PathVariable String id, @RequestBody(required = false) EventRatingService.RateRequest req) {
		return ratings.rateEvent(memberId(), id, req);
	}

	@DeleteMapping("/events/{id}/ratings/mine")
	public Map<String, Object> deleteMyEventRating(@PathVariable String id) {
		return ratings.deleteMyEventRating(memberId(), id);
	}

	@GetMapping("/organizers/{id}/rating-summary")
	public Map<String, Object> organiserRatingSummary(@PathVariable String id) {
		return ratings.organiserRatingSummary(id);
	}

	@GetMapping("/rsvp/{slug}/ratings")
	public Map<String, Object> gatheringRatings(@PathVariable String slug) {
		return ratings.gatheringRatings(slug, viewerId());
	}

	@PostMapping("/rsvp/{slug}/ratings")
	public Map<String, Object> rateGathering(@PathVariable String slug, @RequestBody(required = false) EventRatingService.RateRequest req) {
		return ratings.rateGathering(memberId(), slug, req);
	}

	@DeleteMapping("/rsvp/{slug}/ratings/mine")
	public Map<String, Object> deleteMyGatheringRating(@PathVariable String slug) {
		return ratings.deleteMyGatheringRating(memberId(), slug);
	}
}
