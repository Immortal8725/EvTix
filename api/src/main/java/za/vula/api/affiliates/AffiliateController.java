package za.vula.api.affiliates;

import java.util.Map;
import java.util.UUID;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import za.vula.api.security.AuthUser;
import za.vula.api.service.AuthService;

@RestController
@RequestMapping("/api/v1")
public class AffiliateController {
	private final AffiliateService affiliates;
	private final AuthService auth;

	public AffiliateController(AffiliateService affiliates, AuthService auth) {
		this.affiliates = affiliates;
		this.auth = auth;
	}

	@GetMapping("/affiliate/me")
	@PreAuthorize("hasRole('AFFILIATE')")
	public Map<String, Object> me() {
		return affiliates.dashboard(auth.require(AuthUser.current().id()));
	}

	@PutMapping("/affiliate/bank")
	@PreAuthorize("hasRole('AFFILIATE')")
	public Map<String, Object> bank(@RequestBody Map<String, Object> body) {
		return affiliates.saveBank(auth.require(AuthUser.current().id()), body);
	}

	@PostMapping("/affiliate/payouts")
	@PreAuthorize("hasRole('AFFILIATE')")
	public Map<String, Object> requestPayout() {
		return affiliates.requestPayout(auth.require(AuthUser.current().id()));
	}

	/** Public: counts a visit through an affiliate link. Always 204 so codes cannot be probed. */
	@PostMapping("/affiliates/click")
	public org.springframework.http.ResponseEntity<Void> click(@RequestBody(required = false) Map<String, Object> body) {
		affiliates.click(body == null || body.get("code") == null ? null : body.get("code").toString());
		return org.springframework.http.ResponseEntity.noContent().build();
	}

	@GetMapping("/super/affiliates")
	@PreAuthorize("hasRole('SUPER_ADMIN')")
	public Map<String, Object> list() {
		return affiliates.list();
	}

	@PutMapping("/super/affiliates/{id}")
	@PreAuthorize("hasRole('SUPER_ADMIN')")
	public Map<String, Object> update(@PathVariable UUID id, @RequestBody Map<String, Object> body) {
		return affiliates.update(id, body);
	}

	@PutMapping("/super/affiliates/{id}/bank/{decision}")
	@PreAuthorize("hasRole('SUPER_ADMIN')")
	public Map<String, Object> bankDecision(@PathVariable UUID id, @PathVariable String decision,
			@RequestBody(required = false) Map<String, Object> body) {
		return affiliates.decideBank(id, "verify".equals(decision),
				body == null || body.get("reason") == null ? null : body.get("reason").toString());
	}

	@PutMapping("/super/affiliate-payouts/{id}/{action}")
	@PreAuthorize("hasRole('SUPER_ADMIN')")
	public Map<String, Object> payout(@PathVariable UUID id, @PathVariable String action,
			@RequestBody(required = false) Map<String, Object> body) {
		return affiliates.decidePayout(id, action, body);
	}
}
