package za.vula.api.social;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.web.bind.annotation.*;
import za.vula.api.common.ApiException;
import za.vula.api.security.AuthUser;

@RestController
@RequestMapping("/api/v1/squads")
public class SquadController {
	private final SquadService squads;

	public SquadController(SquadService squads) {
		this.squads = squads;
	}

	private static UUID actorId() {
		return AuthUser.optional().filter(u -> u.staffId() == null).map(AuthUser::id)
				.orElseThrow(() -> ApiException.unauthorized("Sign in with your own Azantix account"));
	}

	@GetMapping
	public Map<String, Object> mySquads() {
		return squads.mySquads(actorId());
	}

	@PostMapping
	public Map<String, Object> create(@RequestBody SquadService.CreateSquadRequest req) {
		return squads.createSquad(actorId(), req);
	}

	@GetMapping("/{id}")
	public Map<String, Object> detail(@PathVariable UUID id) {
		return squads.getSquad(actorId(), id);
	}

	@PostMapping("/{id}/invite")
	public Map<String, Object> invite(@PathVariable UUID id, @RequestBody SquadService.InviteRequest req) {
		return squads.inviteMember(actorId(), id, req.handle());
	}

	@GetMapping("/join/{code}")
	public Map<String, Object> previewInvite(@PathVariable String code) {
		return squads.previewByInviteCode(code);
	}

	@PostMapping("/join/{code}")
	public Map<String, Object> join(@PathVariable String code) {
		return squads.joinByInviteCode(actorId(), code);
	}

	@PutMapping("/{id}/rsvp")
	public Map<String, Object> rsvp(@PathVariable UUID id, @RequestBody SquadService.RsvpRequest req) {
		return squads.updateRsvp(actorId(), id, req.status());
	}

	@GetMapping("/{id}/messages")
	public Map<String, Object> messages(@PathVariable UUID id) {
		return squads.listMessages(actorId(), id);
	}

	@PostMapping("/{id}/messages")
	public Map<String, Object> postMessage(@PathVariable UUID id, @RequestBody SquadService.SquadMessageRequest req) {
		return squads.postMessage(actorId(), id, req);
	}

	@PostMapping("/{id}/polls")
	public Map<String, Object> createPoll(@PathVariable UUID id, @RequestBody SquadService.CreatePollRequest req) {
		List<Map<String, Object>> polls = squads.createPoll(actorId(), id, req);
		return Map.of("polls", polls);
	}

	@PostMapping("/{id}/polls/{pollId}/vote")
	public Map<String, Object> vote(@PathVariable UUID id, @PathVariable UUID pollId, @RequestBody SquadService.VoteRequest req) {
		List<Map<String, Object>> polls = squads.vote(actorId(), id, pollId, req.optionId());
		return Map.of("polls", polls);
	}
}
