package za.vula.api.conversion;

import java.util.Map;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import za.vula.api.security.AuthUser;
import za.vula.api.service.AuthService;

@RestController
@RequestMapping("/api/v1")
public class ConversionController {
	private final ConversionService svc;
	private final AuthService auth;

	public ConversionController(ConversionService svc, AuthService auth) {
		this.svc = svc;
		this.auth = auth;
	}

	@PostMapping("/orders/{id}/reminder")
	public Map<String, Object> reminder(@PathVariable UUID id, @RequestBody Map<String, Object> body) {
		return svc.optIn(auth.require(AuthUser.current().id()), id, Boolean.TRUE.equals(body.get("on")), (String) body.get("channel"));
	}

	// Public: the event page loads these only after the buyer accepts marketing cookies.
	@GetMapping("/events/{id}/pixels")
	public Map<String, Object> pixels(@PathVariable UUID id) {
		return svc.pixels(id);
	}

	// Organiser only: CatalogService.owned refuses anyone who does not run the event.
	@PutMapping("/organizer/events/{id}/pixels")
	public Map<String, Object> setPixels(@PathVariable UUID id, @RequestBody Map<String, String> body) {
		return svc.setPixels(auth.require(AuthUser.current().id()), id, body.get("metaPixelId"), body.get("googleTagId"));
	}
}
