package za.vula.api.insurance;

import java.util.Map;
import java.util.UUID;
import org.springframework.web.bind.annotation.*;
import za.vula.api.security.AuthUser;
import za.vula.api.service.AuthService;

@RestController
@RequestMapping("/api/v1/orders/{id}/insurance")
public class InsuranceController {
	private final InsuranceService svc;
	private final AuthService auth;

	public InsuranceController(InsuranceService svc, AuthService auth) {
		this.svc = svc;
		this.auth = auth;
	}

	@GetMapping
	public Map<String, Object> quote(@PathVariable UUID id) {
		return svc.quote(auth.require(AuthUser.current().id()), id);
	}

	@PutMapping
	public Map<String, Object> optIn(@PathVariable UUID id, @RequestBody Map<String, Object> body) {
		return svc.optIn(auth.require(AuthUser.current().id()), id, Boolean.TRUE.equals(body.get("insured")));
	}

	@PostMapping("/claim")
	public Map<String, Object> claim(@PathVariable UUID id, @RequestBody Map<String, Object> body) {
		Object detail = body.get("detail");
		return svc.claim(auth.require(AuthUser.current().id()), id, String.valueOf(body.get("reason")),
				detail == null ? null : String.valueOf(detail).substring(0, Math.min(500, String.valueOf(detail).length())));
	}
}
