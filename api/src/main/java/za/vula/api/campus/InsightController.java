package za.vula.api.campus;

import java.util.Map;
import java.util.UUID;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import za.vula.api.security.AuthUser;
import za.vula.api.service.AuthService;

@RestController
@RequestMapping("/api/v1")
public class InsightController {
	private final InsightService svc;
	private final AuthService auth;

	public InsightController(InsightService svc, AuthService auth) {
		this.svc = svc;
		this.auth = auth;
	}

	@GetMapping("/organizer/events/{id}/attendance-insights")
	@PreAuthorize("hasAnyRole('ORGANIZER','ORGANISER','ADMIN')")
	public Map<String, Object> event(@PathVariable UUID id) {
		return svc.event(auth.require(AuthUser.current().id()), id);
	}

	@GetMapping("/campus/societies/{id}/insights")
	public Map<String, Object> society(@PathVariable UUID id) {
		AuthUser me = AuthUser.current();
		return svc.society(auth.require(me.id()), id, me.isAdmin());
	}
}
