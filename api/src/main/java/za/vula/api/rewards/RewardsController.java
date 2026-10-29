package za.vula.api.rewards;

import java.util.Map;
import java.util.UUID;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import za.vula.api.security.AuthUser;

@RestController
@RequestMapping("/api/v1/me")
@PreAuthorize("isAuthenticated()")
public class RewardsController {
	private final RewardsService rewards;

	public RewardsController(RewardsService rewards) {
		this.rewards = rewards;
	}

	@GetMapping("/rewards")
	public Map<String, Object> rewards() {
		return rewards.view(AuthUser.current().id());
	}

	@PutMapping("/friends-going")
	public Map<String, Object> optIn(@RequestBody Map<String, Object> body) {
		return rewards.setFriendsGoing(AuthUser.current().id(), Boolean.TRUE.equals(body.get("on")));
	}

	@GetMapping("/friends-going/{eventId}")
	public Map<String, Object> going(@PathVariable UUID eventId) {
		return rewards.friendsGoing(AuthUser.current().id(), eventId);
	}
}
