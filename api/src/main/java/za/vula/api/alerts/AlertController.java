package za.vula.api.alerts;

import java.util.Map;
import java.util.UUID;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import za.vula.api.security.AuthUser;
import za.vula.api.service.AuthService;

@RestController
@RequestMapping("/api/v1/organizer")
public class AlertController {
	private final AlertService svc;
	private final AuthService auth;

	public AlertController(AlertService svc, AuthService auth) {
		this.svc = svc;
		this.auth = auth;
	}

	@GetMapping("/events/{id}/forecast")
	@PreAuthorize("hasAnyRole('ORGANIZER','ORGANISER','ADMIN')")
	public Map<String, Object> forecast(@PathVariable UUID id) {
		return svc.forecast(auth.require(AuthUser.current().id()), id);
	}

	@GetMapping("/events/{id}/alerts")
	@PreAuthorize("hasAnyRole('ORGANIZER','ORGANISER','ADMIN')")
	public Map<String, Object> alerts(@PathVariable UUID id) {
		return svc.preferences(auth.require(AuthUser.current().id()), id);
	}

	@PutMapping("/events/{id}/alerts")
	@PreAuthorize("hasAnyRole('ORGANIZER','ORGANISER','ADMIN')")
	public Map<String, Object> setAlerts(@PathVariable UUID id, @RequestBody Map<String, Object> body) {
		return svc.setEnabled(auth.require(AuthUser.current().id()), id, Boolean.TRUE.equals(body.get("enabled")));
	}
}
