package za.vula.api.crew;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1")
public class CrewDirectoryController {
	private final CrewDirectoryService dir;

	public CrewDirectoryController(CrewDirectoryService dir) {
		this.dir = dir;
	}

	@GetMapping("/crew/skills")
	public Map<String, Object> skills() {
		return Map.of("skills", CrewDirectoryService.skills());
	}

	// Crew (granted crew role; the service also requires a crew profile)
	@GetMapping("/crew/me/profile")
	@PreAuthorize("hasRole('CREW')")
	public Map<String, Object> profile() {
		return dir.myProfile();
	}

	@PutMapping("/crew/me/profile")
	@PreAuthorize("hasRole('CREW')")
	public Map<String, Object> save(@RequestBody Map<String, Object> body) {
		return dir.saveProfile(body);
	}

	@PostMapping("/crew/me/portfolio")
	@PreAuthorize("hasRole('CREW')")
	public Map<String, Object> addItem(@RequestBody Map<String, Object> body) {
		return dir.addPortfolio(body);
	}

	@DeleteMapping("/crew/me/portfolio/{id}")
	@PreAuthorize("hasRole('CREW')")
	public Map<String, Object> removeItem(@PathVariable UUID id) {
		return dir.removePortfolio(id);
	}

	@GetMapping("/crew/requests")
	@PreAuthorize("hasRole('CREW')")
	public Map<String, Object> myRequests() {
		return Map.of("requests", dir.crewRequests());
	}

	@PostMapping("/crew/requests/{id}/{decision}")
	@PreAuthorize("hasRole('CREW')")
	public Map<String, Object> decide(@PathVariable UUID id, @PathVariable String decision, @RequestBody(required = false) Map<String, Object> body) {
		boolean accept = switch (decision) {
			case "accept" -> true;
			case "decline" -> false;
			default -> throw za.vula.api.common.ApiException.bad("Use accept or decline");
		};
		return dir.decide(id, accept, body == null || body.get("reason") == null ? null : body.get("reason").toString());
	}

	// Organiser
	@GetMapping("/organizer/events/{eventId}/crew/search")
	@PreAuthorize("hasAnyRole('ORGANIZER','ORGANISER','ADMIN')")
	public Map<String, Object> search(@PathVariable UUID eventId, @RequestParam(required = false) String role,
			@RequestParam(required = false) Integer maxKm) {
		return dir.search(eventId, role, maxKm);
	}

	@GetMapping("/organizer/crew/{crewId}/profile")
	@PreAuthorize("hasAnyRole('ORGANIZER','ORGANISER','ADMIN')")
	public Map<String, Object> crewProfile(@PathVariable UUID crewId) {
		return dir.publicProfile(crewId);
	}

	@PostMapping("/organizer/events/{eventId}/crew/requests")
	@PreAuthorize("hasAnyRole('ORGANIZER','ORGANISER','ADMIN')")
	public Map<String, Object> request(@PathVariable UUID eventId, @RequestBody Map<String, Object> body) {
		return dir.request(eventId, body);
	}

	@GetMapping("/organizer/crew/requests")
	@PreAuthorize("hasAnyRole('ORGANIZER','ORGANISER','ADMIN')")
	public Map<String, Object> orgRequests() {
		List<Map<String, Object>> r = dir.organiserRequests();
		return Map.of("requests", r);
	}

	@PostMapping("/organizer/crew/requests/{id}/cancel")
	@PreAuthorize("hasAnyRole('ORGANIZER','ORGANISER','ADMIN')")
	public Map<String, Object> cancel(@PathVariable UUID id) {
		return dir.cancel(id);
	}
}
