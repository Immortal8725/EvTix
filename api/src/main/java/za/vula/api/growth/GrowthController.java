package za.vula.api.growth;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import za.vula.api.security.AuthUser;
import za.vula.api.service.AuthService;

@RestController
@RequestMapping("/api/v1")
public class GrowthController {
	private final GrowthService svc;
	private final AuthService auth;

	public GrowthController(GrowthService svc, AuthService auth) {
		this.svc = svc;
		this.auth = auth;
	}

	@PutMapping("/orders/{id}/source")
	public Map<String, Object> source(@PathVariable UUID id, @RequestBody Map<String, Object> body) {
		return svc.source(auth.require(AuthUser.current().id()), id, body);
	}

	// Public, under the cached /events/ GET rules.
	@GetMapping("/events/trending")
	public List<Map<String, Object>> trending(@RequestParam(required = false) String city, @RequestParam(defaultValue = "8") int limit) {
		return svc.trending(city, limit);
	}

	@GetMapping("/organizer/events/{id}/reports")
	@PreAuthorize("hasAnyRole('ORGANIZER','ORGANISER','ADMIN')")
	public Map<String, Object> report(@PathVariable UUID id) {
		return svc.report(auth.require(AuthUser.current().id()), id);
	}

	@GetMapping("/organizer/campaigns")
	@PreAuthorize("hasAnyRole('ORGANIZER','ORGANISER','ADMIN')")
	public Map<String, Object> campaigns() {
		return svc.audience(auth.require(AuthUser.current().id()));
	}

	@PostMapping("/organizer/campaigns")
	@PreAuthorize("hasAnyRole('ORGANIZER','ORGANISER','ADMIN')")
	public Map<String, Object> send(@RequestBody Map<String, Object> body) {
		return svc.sendCampaign(auth.require(AuthUser.current().id()), body);
	}

	@PostMapping("/organizer/events/{id}/featured")
	@PreAuthorize("hasAnyRole('ORGANIZER','ORGANISER','ADMIN')")
	public Map<String, Object> featured(@PathVariable UUID id, @RequestBody Map<String, Object> body) {
		int weeks;
		try {
			weeks = Integer.parseInt(String.valueOf(body.getOrDefault("weeks", "1")));
		} catch (NumberFormatException e) {
			throw za.vula.api.common.ApiException.bad("Feature for 1 to 8 weeks");
		}
		return svc.requestFeatured(auth.require(AuthUser.current().id()), id, weeks);
	}
}
