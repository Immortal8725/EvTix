package za.vula.api.geonotify;

import java.util.Map;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import za.vula.api.domain.User;
import za.vula.api.security.AuthUser;
import za.vula.api.service.AuthService;

/** Nearby alerts and push tokens. Every route needs a signed-in buyer (not in HttpAccess.PUBLIC_*). */
@RestController
@RequestMapping("/api/v1/me")
public class NearbyAlertController {
	private final NearbyAlertService alerts;
	private final PushService push;
	private final AuthService auth;

	public NearbyAlertController(NearbyAlertService alerts, PushService push, AuthService auth) {
		this.alerts = alerts;
		this.push = push;
		this.auth = auth;
	}

	private User current() {
		return auth.require(AuthUser.current().id());
	}

	@GetMapping("/nearby-alerts")
	public Map<String, Object> settings() {
		return alerts.settings(current());
	}

	@PutMapping("/nearby-alerts")
	public Map<String, Object> save(@RequestBody Map<String, Object> body) {
		return alerts.save(current(), body);
	}

	/** Switch off and delete the stored area, the sent-list and push tokens. */
	@DeleteMapping("/nearby-alerts")
	public Map<String, Object> delete() {
		return alerts.deleteAll(current());
	}

	/** Body: {lat, lng} rounded on the device, or {city}. Only a coarse area is kept. */
	@PostMapping("/nearby-alerts/position")
	public Map<String, Object> position(@RequestBody Map<String, Object> body) {
		return alerts.report(current(), body);
	}

	@PostMapping("/push-tokens")
	public Map<String, Object> register(@RequestBody Map<String, Object> body) {
		push.register(current().getId(), body.get("token"), body.get("platform"));
		return Map.of("saved", true, "pushReady", push.configured());
	}

	@DeleteMapping("/push-tokens")
	public Map<String, Object> unregister(@RequestBody(required = false) Map<String, Object> body) {
		return Map.of("removed", push.unregister(current().getId(), body == null ? null : body.get("token")));
	}

	@Scheduled(fixedDelayString = "${VULA_NEARBY_PRUNE_MS:3600000}", initialDelay = 120_000)
	public void prune() {
		try {
			alerts.prune();
		} catch (RuntimeException ignored) {
			// Housekeeping only; the next run tries again.
		}
	}
}
