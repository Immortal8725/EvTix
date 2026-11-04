package za.vula.api.web;

import jakarta.servlet.http.HttpServletRequest;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import za.vula.api.payments.PaymentGateway;

@RestController
@RequestMapping("/api/v1/webhooks")
public class WebhookController {
	private final PaymentGateway payments;

	public WebhookController(PaymentGateway payments) {
		this.payments = payments;
	}

	@PostMapping("/peach")
	public Map<String, Object> peach(HttpServletRequest req,
			@RequestHeader(value = "X-Peach-Signature", required = false) String sig,
			@RequestHeader(value = "X-Webhook-Signature", required = false) String alt) throws Exception {
		return payments.peachWebhook(raw(req), sig == null || sig.isBlank() ? alt : sig);
	}

	@PostMapping("/paystack")
	public Map<String, Object> paystack(HttpServletRequest req,
			@RequestHeader(value = "X-Paystack-Signature", required = false) String sig) throws Exception {
		return payments.paystackWebhook(raw(req), sig);
	}

	@PostMapping("/cash")
	public Map<String, Object> cash(HttpServletRequest req, @org.springframework.web.bind.annotation.RequestHeader(value = "x-signature", required = false) String sig)
			throws java.io.IOException {
		return payments.cashWebhook(new String(req.getInputStream().readAllBytes(), java.nio.charset.StandardCharsets.UTF_8), sig);
	}

	@PostMapping("/bnpl")
	public Map<String, Object> bnpl(HttpServletRequest req, @org.springframework.web.bind.annotation.RequestHeader(value = "x-signature", required = false) String sig)
			throws java.io.IOException {
		return payments.bnplWebhook(new String(req.getInputStream().readAllBytes(), java.nio.charset.StandardCharsets.UTF_8), sig);
	}

	@PostMapping("/ozow")
	public Map<String, Object> ozow(@org.springframework.web.bind.annotation.RequestParam Map<String, String> fields) {
		return payments.ozowWebhook(fields);
	}

	@PostMapping(value = "/payfast")
	public Map<String, Object> payfast(HttpServletRequest req) throws Exception {
		return payments.payfastWebhook(raw(req), za.vula.api.onsale.BotGuard.clientIp(req));
	}

	@PostMapping("/snapscan")
	public Map<String, Object> snapscan(HttpServletRequest req,
			@RequestHeader(value = "Authorization", required = false) String auth) throws Exception {
		return payments.snapscanWebhook(raw(req), auth);
	}

	@PostMapping("/mpesa")
	public Map<String, Object> mpesa(HttpServletRequest req,
			@RequestHeader(value = "X-EvTix-Mpesa-Secret", required = false) String secret,
			@RequestHeader(value = "X-Vula-Mpesa-Secret", required = false) String legacy) throws Exception {
		return payments.mpesaWebhook(raw(req), secret == null || secret.isBlank() ? legacy : secret);
	}

	private static String raw(HttpServletRequest req) throws Exception {
		return new String(req.getInputStream().readAllBytes(), StandardCharsets.UTF_8);
	}
}
