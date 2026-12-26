package za.vula.api.rsvp;

import java.util.Map;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import za.vula.api.common.ApiException;
import za.vula.api.security.AuthUser;

@RestController
@RequestMapping("/api/v1/rsvp")
public class RsvpController {
	private final RsvpService rsvp;

	public RsvpController(RsvpService rsvp) {
		this.rsvp = rsvp;
	}

	private static UUID actorId() {
		return AuthUser.optional().filter(u -> u.staffId() == null).map(AuthUser::id)
				.orElseThrow(() -> ApiException.unauthorized("Sign in with your own Azantix account"));
	}

	private static UUID optionalActorId() {
		return AuthUser.optional().filter(u -> u.staffId() == null).map(AuthUser::id).orElse(null);
	}

	@PostMapping
	public Map<String, Object> create(@RequestBody RsvpService.CreateRsvpRequest req) {
		return rsvp.create(actorId(), req);
	}

	@GetMapping("/mine")
	public Map<String, Object> mine() {
		return rsvp.mine(actorId());
	}

	@GetMapping("/shop/{shopId}")
	public Map<String, Object> byShop(@PathVariable UUID shopId) {
		return rsvp.byShop(shopId, optionalActorId());
	}

	@GetMapping("/{slug}")
	public Map<String, Object> getBySlug(
			@PathVariable String slug,
			@RequestParam(required = false) String code) {
		return rsvp.getBySlug(slug, code, optionalActorId());
	}

	@PostMapping("/{id}/respond")
	public Map<String, Object> respond(
			@PathVariable UUID id,
			@RequestBody RsvpService.RespondRsvpRequest req) {
		return rsvp.respond(actorId(), id, req);
	}

	@PostMapping("/{id}/table-request")
	public Map<String, Object> requestTable(
			@PathVariable UUID id,
			@RequestBody RsvpService.TableRequestBody req) {
		return rsvp.requestTable(actorId(), id, req);
	}

	@PostMapping("/{id}/guests/{guestId}/decision")
	public Map<String, Object> decideGuest(
			@PathVariable UUID id,
			@PathVariable UUID guestId,
			@RequestBody RsvpService.GuestDecisionRequest req) {
		return rsvp.decideGuest(actorId(), id, guestId, req);
	}

	@PostMapping("/{id}/group-off-theme")
	public Map<String, Object> groupOffTheme(@PathVariable UUID id) {
		return rsvp.groupOffTheme(actorId(), id);
	}

	@PostMapping("/{id}/invite")
	public Map<String, Object> inviteFriends(
			@PathVariable UUID id,
			@RequestBody RsvpService.InviteFriendsRequest req) {
		return rsvp.inviteFriends(actorId(), id, req);
	}

	@PostMapping("/{id}/tables")
	public Map<String, Object> addTable(
			@PathVariable UUID id,
			@RequestBody RsvpService.AddTableRequest req) {
		return rsvp.addTable(actorId(), id, req);
	}
}
