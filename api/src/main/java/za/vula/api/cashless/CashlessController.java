package za.vula.api.cashless;

import java.util.Map;
import java.util.UUID;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import za.vula.api.common.ApiException;
import za.vula.api.security.AuthUser;
import za.vula.api.service.AuthService;

@RestController
@RequestMapping("/api/v1")
public class CashlessController {
	private final CashlessService svc;
	private final AuthService auth;

	public CashlessController(CashlessService svc, AuthService auth) {
		this.svc = svc;
		this.auth = auth;
	}

	@GetMapping("/events/{id}/cashless")
	public Map<String, Object> wallet(@PathVariable UUID id) {
		return svc.wallet(auth.require(AuthUser.current().id()), id);
	}

	/** Called from the payment confirmation path; admin-only here until the provider webhook is wired with live keys. */
	@PostMapping("/admin/events/{id}/cashless/topup")
	@PreAuthorize("hasRole('ADMIN')")
	public Map<String, Object> topup(@PathVariable UUID id, @RequestBody Map<String, Object> body) {
		UUID userId = UUID.fromString(String.valueOf(body.get("userId")));
		return svc.topup(auth.require(userId), id, cents(body.get("amount")), String.valueOf(body.getOrDefault("paymentRef", "")));
	}

	@PostMapping("/events/{id}/cashless/wristband")
	public Map<String, Object> link(@PathVariable UUID id, @RequestBody Map<String, Object> body) {
		return svc.linkWristband(auth.require(AuthUser.current().id()), id, String.valueOf(body.get("tagUid")));
	}

	@PostMapping("/events/{id}/cashless/refund")
	public Map<String, Object> refund(@PathVariable UUID id) {
		return svc.refundBalance(auth.require(AuthUser.current().id()), id);
	}

	/** Vendor POS: gate/vendor staff session only, assigned to this event. */
	@PostMapping("/pos/events/{id}/charge")
	public Map<String, Object> charge(@PathVariable UUID id, @RequestBody Map<String, Object> body) {
		Object vendor = body.get("vendorId");
		return svc.charge(AuthUser.current(), id, String.valueOf(body.get("tagUid")), cents(body.get("amount")),
				body.get("clientRef") == null ? null : String.valueOf(body.get("clientRef")),
				Boolean.TRUE.equals(body.get("offline")), vendor == null ? null : UUID.fromString(String.valueOf(vendor)));
	}

	private static long cents(Object v) {
		try {
			return CashlessRules.cents(v);
		} catch (IllegalArgumentException e) {
			throw ApiException.bad(e.getMessage());
		}
	}
}
