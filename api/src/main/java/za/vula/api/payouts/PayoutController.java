package za.vula.api.payouts;

import java.util.Map;
import java.util.UUID;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import za.vula.api.security.AuthUser;

@RestController
@RequestMapping("/api/v1")
public class PayoutController {
	private final PayoutService payouts;
	private final SameDayPayoutService sameDay;

	public PayoutController(PayoutService payouts, SameDayPayoutService sameDay) {
		this.payouts = payouts;
		this.sameDay = sameDay;
	}

	@GetMapping("/organizer/payouts/same-day")
	@PreAuthorize("hasAnyRole('ORGANIZER','ORGANISER')")
	public Map<String, Object> sameDay() {
		return sameDay.view(AuthUser.current().id());
	}

	@PutMapping("/organizer/payouts/schedule")
	@PreAuthorize("hasAnyRole('ORGANIZER','ORGANISER')")
	public Map<String, Object> schedule(@RequestBody Map<String, Object> body) {
		return sameDay.saveSchedule(AuthUser.current().id(), body);
	}

	@PostMapping("/organizer/payouts/requests")
	@PreAuthorize("hasAnyRole('ORGANIZER','ORGANISER')")
	public Map<String, Object> requestPayout(@RequestBody Map<String, Object> body) {
		return sameDay.request(AuthUser.current().id(), body);
	}

	@GetMapping("/organizer/payouts/summary")
	@PreAuthorize("hasAnyRole('ORGANIZER','ORGANISER')")
	public Map<String, Object> mine() {
		return payouts.organiserView(AuthUser.current().id());
	}

	@PutMapping("/organizer/bank")
	@PreAuthorize("hasAnyRole('ORGANIZER','ORGANISER')")
	public Map<String, Object> saveBank(@RequestBody Map<String, Object> body) {
		return payouts.saveBank(AuthUser.current().id(), body);
	}

	@GetMapping("/super/banks")
	@PreAuthorize("hasRole('SUPER_ADMIN')")
	public Map<String, Object> banks(@RequestParam(required = false) String status) {
		return Map.of("banks", payouts.bankQueue(status));
	}

	@PutMapping("/super/banks/{organizerId}/{decision}")
	@PreAuthorize("hasRole('SUPER_ADMIN')")
	public Map<String, Object> decideBank(@PathVariable UUID organizerId, @PathVariable String decision,
			@RequestBody(required = false) Map<String, Object> body) {
		boolean verify = switch (decision) {
			case "verify" -> true;
			case "reject" -> false;
			default -> throw za.vula.api.common.ApiException.bad("Use verify or reject");
		};
		return payouts.decideBank(organizerId, verify, body == null || body.get("reason") == null ? null : body.get("reason").toString());
	}

	@GetMapping("/super/payouts/readiness")
	@PreAuthorize("hasRole('SUPER_ADMIN')")
	public Map<String, Object> readiness() {
		return payouts.readiness();
	}

	@GetMapping("/super/payouts/batches")
	@PreAuthorize("hasRole('SUPER_ADMIN')")
	public Map<String, Object> batches() {
		return Map.of("batches", payouts.batches());
	}

	@PostMapping("/super/payouts/batches")
	@PreAuthorize("hasRole('SUPER_ADMIN')")
	public Map<String, Object> create() {
		return payouts.createBatch();
	}

	@GetMapping("/super/payouts/batches/{id}")
	@PreAuthorize("hasRole('SUPER_ADMIN')")
	public Map<String, Object> batch(@PathVariable UUID id) {
		return payouts.batch(id);
	}

	@PostMapping("/super/payouts/batches/{id}/export")
	@PreAuthorize("hasRole('SUPER_ADMIN')")
	public Map<String, Object> export(@PathVariable UUID id) {
		return payouts.export(id);
	}

	@PostMapping("/super/payouts/batches/{id}/submit")
	@PreAuthorize("hasRole('SUPER_ADMIN')")
	public Map<String, Object> submit(@PathVariable UUID id) {
		return payouts.submit(id);
	}

	@PostMapping("/super/payouts/batches/{id}/confirm-paid")
	@PreAuthorize("hasRole('SUPER_ADMIN')")
	public Map<String, Object> confirm(@PathVariable UUID id, @RequestBody Map<String, Object> body) {
		return payouts.confirmPaid(id, body.get("bankReference") == null ? null : body.get("bankReference").toString());
	}

	@PostMapping("/super/payouts/batches/{id}/cancel")
	@PreAuthorize("hasRole('SUPER_ADMIN')")
	public Map<String, Object> cancel(@PathVariable UUID id) {
		return payouts.cancel(id);
	}
}
