package za.vula.api.web;

import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import za.vula.api.domain.Payment;
import za.vula.api.payments.PaymentGateway;

/**
 * Hosted "Test payment" page for demo/test servers. Every route answers 404 unless SimulatedPay is active,
 * so production (where demo is refused) never serves it.
 */
@RestController
@RequestMapping("/api/v1/test-pay")
public class TestPayController {
	private final PaymentGateway payments;

	public TestPayController(PaymentGateway payments) {
		this.payments = payments;
	}

	@GetMapping(value = "/{ref}", produces = MediaType.TEXT_HTML_VALUE)
	public ResponseEntity<String> page(@PathVariable String ref) {
		Payment p = payments.simulatedPayment(ref).orElse(null);
		if (p == null) {
			return notFound();
		}
		if (!"pending".equals(p.getStatus())) {
			return html(HttpStatus.OK, "Test payment", "This test payment is already " + esc(p.getStatus()) + ".",
					"Go back to the Azantix app to see your order.", "");
		}
		String base = "/api/v1/test-pay/" + esc(ref);
		String buttons = "<form method=post action='" + base + "/pay'><button class=pay>Pay (success)</button></form>"
				+ "<form method=post action='" + base + "/decline'><button class=decline>Decline</button></form>"
				+ "<form method=post action='" + base + "/cancel'><button class=cancel>Cancel</button></form>";
		return html(HttpStatus.OK, "Test payment",
				esc(p.getCurrency()) + " " + esc(p.getAmount().toPlainString()),
				"TEST SERVER - no real money moves. Choose an outcome:", buttons);
	}

	@PostMapping(value = "/{ref}/{action}", produces = MediaType.TEXT_HTML_VALUE)
	public ResponseEntity<String> act(@PathVariable String ref, @PathVariable String action) {
		Payment p = payments.simulatedPayment(ref).orElse(null);
		if (p == null) {
			return notFound();
		}
		if (!"pending".equals(p.getStatus())) {
			return html(HttpStatus.CONFLICT, "Test payment", "Already " + esc(p.getStatus()) + ".",
					"Go back to the Azantix app.", "");
		}
		switch (action) {
			case "pay" -> {
				payments.simulatedResult(ref, true);
				return html(HttpStatus.OK, "Payment approved", "Test payment approved",
						"Your tickets are being issued. Go back to the Azantix app.", "");
			}
			case "decline" -> {
				payments.simulatedResult(ref, false);
				return html(HttpStatus.OK, "Payment declined", "Test card declined",
						"Go back to the Azantix app to try again.", "");
			}
			case "cancel" -> {
				return html(HttpStatus.OK, "Payment cancelled", "You cancelled the test payment",
						"Nothing was charged. Your hold stays until it expires. Go back to the Azantix app.", "");
			}
			default -> {
				return notFound();
			}
		}
	}

	private static ResponseEntity<String> notFound() {
		return ResponseEntity.status(HttpStatus.NOT_FOUND).contentType(MediaType.TEXT_PLAIN).body("Not found");
	}

	private static ResponseEntity<String> html(HttpStatus status, String title, String heading, String text,
			String extra) {
		String body = "<!doctype html><html><head><meta charset=utf-8><meta name=viewport content='width=device-width,initial-scale=1'>"
				+ "<title>" + title + "</title><style>body{font-family:sans-serif;background:#111;color:#eee;padding:24px;max-width:420px;margin:auto}"
				+ ".tag{background:#c9a227;color:#111;padding:4px 8px;border-radius:4px;font-weight:bold;font-size:12px}"
				+ "button{width:100%;padding:16px;margin:8px 0;font-size:18px;border:0;border-radius:8px}"
				+ ".pay{background:#2e7d32;color:#fff}.decline{background:#b71c1c;color:#fff}.cancel{background:#555;color:#fff}</style></head>"
				+ "<body><span class=tag>AZANTIX TEST PAYMENT</span><h1>" + heading + "</h1><p>" + text + "</p>" + extra
				+ "</body></html>";
		return ResponseEntity.status(status).contentType(MediaType.TEXT_HTML).body(body);
	}

	private static String esc(String s) {
		if (s == null) {
			return "";
		}
		return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("'", "&#39;").replace("\"", "&quot;");
	}
}
