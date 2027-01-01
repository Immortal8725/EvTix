package za.vula.api.checkout;

import java.nio.charset.StandardCharsets;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import za.vula.api.domain.User;
import za.vula.api.security.AuthUser;
import za.vula.api.service.AuthService;

@RestController
@RequestMapping("/api/v1")
public class CheckoutFunnelController {
	private final CheckoutFunnelService funnel;
	private final CheckoutReportService reports;
	private final AuthService auth;

	public CheckoutFunnelController(CheckoutFunnelService funnel, CheckoutReportService reports, AuthService auth) {
		this.funnel = funnel;
		this.reports = reports;
		this.auth = auth;
	}

	private User current() {
		return auth.require(AuthUser.current().id());
	}

	@GetMapping("/orders/{id}/checkout-follow-up")
	public Map<String, Object> followUp(@PathVariable UUID id) {
		return funnel.followUp(current(), id);
	}

	@PostMapping("/orders/{id}/payment-preference")
	public Map<String, Object> preference(@PathVariable UUID id, @RequestBody Map<String, Object> body) {
		Object raw = body == null ? null : body.get("preference");
		return funnel.savePreference(current(), id, raw == null ? null : raw.toString());
	}

	@GetMapping("/admin/checkout")
	@PreAuthorize("hasRole('ADMIN')")
	public Map<String, Object> report(
			@RequestParam(defaultValue = "30d") String range,
			@RequestParam(required = false) String from,
			@RequestParam(required = false) String to,
			@RequestParam(required = false) String eventId,
			@RequestParam(required = false) String organiserId) {
		return reports.report(range, from, to, eventId, organiserId);
	}

	@GetMapping(value = "/admin/checkout.csv", produces = "text/csv; charset=utf-8")
	@PreAuthorize("hasRole('ADMIN')")
	public ResponseEntity<byte[]> csv(
			@RequestParam(defaultValue = "30d") String range,
			@RequestParam(required = false) String from,
			@RequestParam(required = false) String to,
			@RequestParam(required = false) String eventId,
			@RequestParam(required = false) String organiserId) {
		String csv = reports.csv(range, from, to, eventId, organiserId);
		return ResponseEntity.ok()
				.header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"azantix-checkout.csv\"")
				.header(HttpHeaders.CACHE_CONTROL, "no-store")
				.contentType(new MediaType("text", "csv", StandardCharsets.UTF_8))
				.body(csv.getBytes(StandardCharsets.UTF_8));
	}
}
