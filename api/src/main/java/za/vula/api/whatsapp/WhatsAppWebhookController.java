package za.vula.api.whatsapp;

import jakarta.servlet.http.HttpServletRequest;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Meta WhatsApp Cloud API webhook: GET for the one-time verify handshake, POST for messages. */
@RestController
@RequestMapping("/api/v1/webhooks/whatsapp")
public class WhatsAppWebhookController {
	private final WhatsAppService wa;

	public WhatsAppWebhookController(WhatsAppService wa) {
		this.wa = wa;
	}

	@GetMapping
	public String verify(@RequestParam("hub.mode") String mode, @RequestParam("hub.verify_token") String token, @RequestParam("hub.challenge") String challenge) {
		return wa.verify(mode, token, challenge);
	}

	@PostMapping
	public Map<String, Object> inbound(HttpServletRequest req, @RequestHeader(value = "X-Hub-Signature-256", required = false) String sig) throws Exception {
		return wa.inbound(new String(req.getInputStream().readAllBytes(), StandardCharsets.UTF_8), sig);
	}
}
