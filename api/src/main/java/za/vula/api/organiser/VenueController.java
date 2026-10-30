package za.vula.api.organiser;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.web.bind.annotation.*;
import za.vula.api.domain.Organizer;
import za.vula.api.security.AuthUser;
import za.vula.api.service.AuthService;
import za.vula.api.trust.TrustService;

/** Saved venue layouts for the seat planner. Approved organisers only; each sees only their own venues. */
@RestController
@RequestMapping("/api/v1/organizer/venues")
public class VenueController {
	private final VenueService venues;
	private final TrustService trust;
	private final AuthService auth;

	public VenueController(VenueService venues, TrustService trust, AuthService auth) {
		this.venues = venues;
		this.trust = trust;
		this.auth = auth;
	}

	private Organizer me() {
		return trust.organiser(auth.require(AuthUser.current().id()));
	}

	@GetMapping
	public List<Map<String, Object>> list() {
		return venues.list(me());
	}

	@GetMapping("/{id}")
	public Map<String, Object> get(@PathVariable UUID id) {
		return venues.get(me(), id);
	}

	@PostMapping
	public Map<String, Object> create(@RequestBody Map<String, Object> body) {
		return venues.create(me(), body);
	}

	@PatchMapping("/{id}")
	public Map<String, Object> update(@PathVariable UUID id, @RequestBody Map<String, Object> body) {
		return venues.update(me(), id, body);
	}

	@DeleteMapping("/{id}")
	public Map<String, Object> delete(@PathVariable UUID id) {
		return venues.delete(me(), id);
	}
}
