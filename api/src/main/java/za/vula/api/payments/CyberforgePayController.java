package za.vula.api.payments;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.HttpServletRequest;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import za.vula.api.common.ApiException;
import za.vula.api.domain.Order;
import za.vula.api.domain.User;
import za.vula.api.repo.OrderRepo;
import za.vula.api.security.AccessPolicy;
import za.vula.api.security.AuthUser;
import za.vula.api.service.AuthService;

@RestController
@RequestMapping("/api/v1")
public class CyberforgePayController {
	private static final ObjectMapper JSON = new ObjectMapper();
	private final CyberforgePayGatewayCheck check;
	private final PaymentGateway gateway;
	private final NamedParameterJdbcTemplate db;

	public CyberforgePayController(PaymentGateway gateway, OrderRepo orders, AuthService auth, NamedParameterJdbcTemplate db) {
		this.check = new CyberforgePayGatewayCheck(gateway, orders, auth);
		this.gateway = gateway;
		this.db = db;
	}

	/**
	 * Called by the web app when the buyer returns to the order, and safe to repeat. The result comes only from a
	 * server-side status lookup at Cyberforge Pay; nothing in the request can mark an order paid.
	 */
	@PostMapping("/orders/{id}/cyberforge/verify")
	public Map<String, Object> verify(@PathVariable UUID id) {
		return check.verify(id);
	}

	/**
	 * Cyberforge Pay merchant webhook. The signature (CFP-Signature: t=...,v1=...) is checked over the raw body with
	 * CYBERFORGE_PAY_WEBHOOK_SECRET, the timestamp must be within 5 minutes, and each CFP-Event-Id is processed once.
	 * Payment results are confirmed with a server-side lookup before an order changes.
	 */
	@PostMapping("/webhooks/cyberforge")
	public ResponseEntity<Map<String, Object>> callback(HttpServletRequest request,
			@RequestHeader(value = "CFP-Signature", required = false) String signature,
			@RequestHeader(value = "CFP-Event-Id", required = false) String eventId) throws java.io.IOException {
		byte[] body = request.getInputStream().readNBytes(65537);
		if (body.length > 65536) {
			return ResponseEntity.status(HttpStatus.PAYLOAD_TOO_LARGE).body(Map.of("accepted", false));
		}
		String secret = CyberforgePay.webhookSecret();
		if (secret.isBlank()) {
			return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
					.body(Map.of("accepted", false, "message", "Cyberforge Pay webhook secret is not configured."));
		}
		if (!CyberforgePay.verifySignature(secret, signature, body, Instant.now().getEpochSecond())) {
			return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("accepted", false, "message", "Invalid signature."));
		}
		JsonNode event;
		try {
			event = JSON.readTree(body);
		} catch (Exception e) {
			return ResponseEntity.badRequest().body(Map.of("accepted", false));
		}
		String id = eventId != null && !eventId.isBlank() ? eventId : event.path("id").asText("");
		if (id.isBlank() || id.length() > 100) {
			return ResponseEntity.badRequest().body(Map.of("accepted", false, "message", "Missing event id."));
		}
		String type = event.path("type").asText("");
		int inserted = db.update("""
				INSERT INTO cyberforge_webhook_events (event_id, event_type) VALUES (:id, :type)
				ON CONFLICT (event_id) DO NOTHING
				""", new MapSqlParameterSource("id", id).addValue("type", type));
		if (inserted == 0) {
			return ResponseEntity.ok(Map.of("accepted", true, "duplicate", true));
		}
		try {
			Map<String, Object> result = gateway.handleCyberforgeEvent(type, event.path("data"));
			return ResponseEntity.ok(Map.of("accepted", true, "duplicate", false, "handled", result.get("handled")));
		} catch (RuntimeException e) {
			// Let Cyberforge Pay retry: forget the event id so the retry is processed.
			db.update("DELETE FROM cyberforge_webhook_events WHERE event_id = :id", Map.of("id", id));
			return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE).body(Map.of("accepted", false));
		}
	}

	static final class CyberforgePayGatewayCheck {
		private final PaymentGateway gateway;
		private final OrderRepo orders;
		private final AuthService auth;

		CyberforgePayGatewayCheck(PaymentGateway gateway, OrderRepo orders, AuthService auth) {
			this.gateway = gateway;
			this.orders = orders;
			this.auth = auth;
		}

		Map<String, Object> verify(UUID orderId) {
			User user = auth.require(AuthUser.current().id());
			Order order = orders.findById(orderId).orElseThrow(() -> ApiException.notFound("Order not found"));
			if (!order.getUserId().equals(user.getId()) && !AccessPolicy.isAdmin(user.getRole())) {
				throw ApiException.forbidden("Not your order");
			}
			return gateway.verifyCyberforge(orderId);
		}
	}
}
