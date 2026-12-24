package za.vula.api.social;

import java.util.Map;
import java.util.UUID;
import org.springframework.web.bind.annotation.*;
import za.vula.api.common.ApiException;
import za.vula.api.security.AuthUser;

@RestController
@RequestMapping("/api/v1")
public class SocialController {
	private final SocialService social;

	public SocialController(SocialService social) {
		this.social = social;
	}

	private static UUID viewerId() {
		return AuthUser.optional().filter(u -> u.staffId() == null).map(AuthUser::id).orElse(null);
	}

	private static UUID actorId() {
		UUID id = viewerId();
		if (id == null) {
			throw ApiException.unauthorized("Sign in with your own Azantix account");
		}
		return id;
	}

	@GetMapping("/me/profile")
	public Map<String, Object> myProfile() {
		return social.myProfile(actorId());
	}

	@PutMapping("/me/profile")
	public Map<String, Object> updateMyProfile(@RequestBody SocialService.UpdateProfileRequest req) {
		return social.updateMyProfile(actorId(), req);
	}

	@GetMapping("/me/follow-requests")
	public Map<String, Object> followRequests() {
		return social.followRequests(actorId());
	}

	@GetMapping("/me/follow-notifications")
	public Map<String, Object> followNotifications() {
		return social.followNotifications(actorId());
	}

	@PostMapping("/me/follow-requests/{followerId}/accept")
	public Map<String, Object> acceptRequest(@PathVariable UUID followerId) {
		return social.acceptRequest(actorId(), followerId);
	}

	@PostMapping("/me/follow-requests/{followerId}/decline")
	public Map<String, Object> declineRequest(@PathVariable UUID followerId) {
		return social.declineRequest(actorId(), followerId);
	}

	@GetMapping("/users/search")
	public Map<String, Object> searchPeople(
			@RequestParam(name = "q", defaultValue = "") String q,
			@RequestParam(name = "limit", defaultValue = "24") int limit) {
		return social.searchPeople(q, limit, viewerId());
	}

	@GetMapping("/users/{handle}")
	public Map<String, Object> publicProfile(@PathVariable String handle) {
		return social.publicProfile(handle, viewerId());
	}

	@PostMapping("/users/{handle}/follow")
	public Map<String, Object> follow(@PathVariable String handle) {
		return social.follow(actorId(), handle);
	}

	@DeleteMapping("/users/{handle}/follow")
	public Map<String, Object> unfollow(@PathVariable String handle) {
		return social.unfollow(actorId(), handle);
	}

	@GetMapping("/users/{handle}/followers")
	public Map<String, Object> followers(
			@PathVariable String handle,
			@RequestParam(name = "limit", defaultValue = "50") int limit) {
		return social.followers(handle, viewerId(), limit);
	}

	@GetMapping("/users/{handle}/following")
	public Map<String, Object> following(
			@PathVariable String handle,
			@RequestParam(name = "limit", defaultValue = "50") int limit) {
		return social.following(handle, viewerId(), limit);
	}
}
