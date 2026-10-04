package za.vula.api.web;

import java.util.Map;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import za.vula.api.domain.User;
import za.vula.api.security.AuthUser;
import za.vula.api.service.AuthService;
import za.vula.api.service.CrewService;

@RestController
@RequestMapping("/api/v1")
public class CrewController {
	private final CrewService crew;
	private final AuthService auth;

	public CrewController(CrewService crew, AuthService auth) {
		this.crew = crew;
		this.auth = auth;
	}

	@GetMapping("/crew")
	public Map<String, Object> roster(@RequestParam(required = false) String role) {
		return Map.of("crew", crew.roster(role));
	}

	@GetMapping("/crew/needs")
	public Map<String, Object> needs(@RequestParam(required = false) String role) {
		return Map.of("needs", crew.openNeeds(role));
	}

	@GetMapping("/crew/needs/{id}")
	public Map<String, Object> need(@PathVariable UUID id) {
		return crew.needDetail(id);
	}

	@GetMapping("/crew/me")
	public Map<String, Object> me() {
		return crew.me(account());
	}

	@PostMapping("/crew/register")
	public Map<String, Object> register(@RequestBody Map<String, Object> body) {
		return crew.register(account(), body);
	}

	@PostMapping("/crew/needs/{id}/bids")
	public Map<String, Object> bid(@PathVariable UUID id, @RequestBody Map<String, Object> body) {
		return crew.bid(account(), id, body);
	}

	@PostMapping("/crew/needs/{id}/interest")
	public Map<String, Object> interest(@PathVariable UUID id, @RequestBody(required = false) Map<String, Object> body) {
		return crew.interest(account(), id, body);
	}

	@GetMapping("/organizer/crew")
	public Map<String, Object> desk() {
		return crew.desk(account());
	}

	@PostMapping("/organizer/events/{eventId}/crew/needs")
	public Map<String, Object> postNeed(@PathVariable UUID eventId, @RequestBody Map<String, Object> body) {
		return crew.postNeed(account(), eventId, body);
	}

	@PostMapping("/organizer/events/{eventId}/crew/hire")
	public Map<String, Object> hire(@PathVariable UUID eventId, @RequestBody Map<String, Object> body) {
		return crew.hire(account(), eventId, body);
	}

	@PostMapping("/organizer/crew/needs/{needId}/pick/{responseId}")
	public Map<String, Object> pick(@PathVariable UUID needId, @PathVariable UUID responseId) {
		return crew.pick(account(), needId, responseId);
	}

	private User account() {
		return auth.require(AuthUser.current().id());
	}
}
