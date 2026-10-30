package za.vula.api.pricing;

import java.math.BigDecimal;
import java.util.Map;
import java.util.UUID;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import za.vula.api.common.ApiException;
import za.vula.api.security.AuthUser;
import za.vula.api.service.AuthService;

@RestController
@RequestMapping("/api/v1")
public class PricingController {
	private final PricingService svc;
	private final AuthService auth;

	public PricingController(PricingService svc, AuthService auth) {
		this.svc = svc;
		this.auth = auth;
	}

	@GetMapping("/events/ticket-types/{typeId}/price")
	public Map<String, Object> quote(@PathVariable UUID typeId) {
		return svc.quote(typeId);
	}

	@PutMapping("/organizer/events/{id}/ticket-types/{typeId}/dynamic-pricing")
	@PreAuthorize("hasAnyRole('ORGANIZER','ORGANISER','ADMIN')")
	public Map<String, Object> configure(@PathVariable UUID id, @PathVariable UUID typeId, @RequestBody Map<String, Object> body) {
		boolean on = Boolean.TRUE.equals(body.get("enabled"));
		return svc.configure(auth.require(AuthUser.current().id()), id, typeId, on, money(body.get("min")), money(body.get("max")));
	}

	private static BigDecimal money(Object v) {
		if (v == null || String.valueOf(v).isBlank()) return null;
		try {
			return new BigDecimal(String.valueOf(v));
		} catch (NumberFormatException e) {
			throw ApiException.bad("Enter prices in rand, e.g. 150.00");
		}
	}
}
