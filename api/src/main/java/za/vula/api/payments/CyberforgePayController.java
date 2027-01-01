package za.vula.api.payments;

import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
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
	private final CyberforgePayGatewayCheck check;

	public CyberforgePayController(PaymentGateway gateway, OrderRepo orders, AuthService auth) {
		this.check = new CyberforgePayGatewayCheck(gateway, orders, auth);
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
	 * Cyberforge Pay (test/sandbox-ci) has no merchant webhook to tenants, so there is nothing that could be verified
	 * here. Every callback is refused rather than trusted.
	 */
	@PostMapping("/webhooks/cyberforge")
	public ResponseEntity<Map<String, Object>> callback() {
		return ResponseEntity.status(HttpStatus.NOT_IMPLEMENTED).body(Map.of(
				"accepted", false,
				"message", "Cyberforge Pay does not send merchant callbacks. Payment status is verified server-side."));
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
