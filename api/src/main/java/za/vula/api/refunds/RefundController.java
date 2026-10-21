package za.vula.api.refunds;

import java.util.Map;
import java.util.UUID;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import za.vula.api.payouts.PayoutService;
import za.vula.api.security.AuthUser;
import za.vula.api.service.AuthService;

@RestController
@RequestMapping("/api/v1")
public class RefundController {
	private final EventChangeService changes;
	private final PayoutService payouts;
	private final AuthService auth;

	public RefundController(EventChangeService changes, PayoutService payouts, AuthService auth) {
		this.changes = changes;
		this.payouts = payouts;
		this.auth = auth;
	}

	@PostMapping("/organizer/events/{id}/cancel")
	@PreAuthorize("hasAnyRole('ORGANIZER','ORGANISER','ADMIN','SUPER_ADMIN')")
	public Map<String, Object> cancel(@PathVariable UUID id, @RequestBody(required = false) Map<String, Object> body) {
		return changes.cancel(auth.require(AuthUser.current().id()), id, body == null ? null : (String) body.get("reason"));
	}

	@PostMapping("/organizer/events/{id}/postpone")
	@PreAuthorize("hasAnyRole('ORGANIZER','ORGANISER','ADMIN','SUPER_ADMIN')")
	public Map<String, Object> postpone(@PathVariable UUID id, @RequestBody Map<String, Object> body) {
		return changes.postpone(auth.require(AuthUser.current().id()), id, String.valueOf(body.get("newStart")),
				(String) body.get("reason"));
	}

	@GetMapping("/refunds/my")
	public Map<String, Object> mine() {
		return changes.mine(auth.require(AuthUser.current().id()));
	}

	@PostMapping("/orders/{id}/postponed-refund")
	public Map<String, Object> postponedRefund(@PathVariable UUID id) {
		return changes.postponedRefund(auth.require(AuthUser.current().id()), id);
	}

	@PutMapping("/super/refunds/{id}/paid")
	@PreAuthorize("hasRole('SUPER_ADMIN')")
	public Map<String, Object> markPaid(@PathVariable UUID id, @RequestBody(required = false) Map<String, Object> body) {
		return changes.markPaid(auth.require(AuthUser.current().id()), id, body == null ? null : (String) body.get("reference"));
	}

	@GetMapping("/organizer/payouts/statement")
	@PreAuthorize("hasAnyRole('ORGANIZER','ORGANISER')")
	public Object statement(@RequestParam(required = false) UUID eventId, @RequestParam(defaultValue = "json") String format) {
		Map<String, Object> s = payouts.statement(AuthUser.current().id(), eventId);
		if ("csv".equalsIgnoreCase(format)) {
			return org.springframework.http.ResponseEntity.ok()
					.header("Content-Disposition", "attachment; filename=azantix-statement.csv")
					.contentType(org.springframework.http.MediaType.parseMediaType("text/csv"))
					.body(PayoutService.statementCsv(s));
		}
		return s;
	}
}
