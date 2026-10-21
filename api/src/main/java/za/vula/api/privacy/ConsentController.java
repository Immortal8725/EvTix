package za.vula.api.privacy;

import java.util.Map;
import java.util.UUID;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import za.vula.api.common.ApiException;
import za.vula.api.repo.OrganizerRepo;
import za.vula.api.security.AuthUser;
import za.vula.api.service.AuthService;

@RestController
@RequestMapping("/api/v1")
public class ConsentController {
	private final ConsentService consents;
	private final AuthService auth;
	private final OrganizerRepo organizers;

	public ConsentController(ConsentService consents, AuthService auth, OrganizerRepo organizers) {
		this.consents = consents;
		this.auth = auth;
		this.organizers = organizers;
	}

	@GetMapping("/me/marketing")
	public Map<String, Object> mine() {
		return Map.of("consents", consents.mine(auth.require(AuthUser.current().id())));
	}

	/** organizerId "azantix" = the separate Azantix cross-promotion opt-in. */
	@PutMapping("/me/marketing/{organizerId}")
	public Map<String, Object> set(@PathVariable String organizerId, @RequestBody Map<String, Object> body) {
		UUID org = "azantix".equalsIgnoreCase(organizerId) ? null : UUID.fromString(organizerId);
		Object g = body.get("granted");
		if (g == null) throw ApiException.bad("Say yes or no");
		return consents.set(auth.require(AuthUser.current().id()), org, Boolean.parseBoolean(g.toString()),
				body.get("source") == null ? "settings" : body.get("source").toString());
	}

	@GetMapping("/organizer/marketing/summary")
	@PreAuthorize("hasAnyRole('ORGANIZER','ORGANISER')")
	public Map<String, Object> summary() {
		var o = organizers.findByUserId(AuthUser.current().id()).orElseThrow(() -> ApiException.forbidden("Become an organiser first"));
		return consents.organiserSummary(o.getId());
	}
}
