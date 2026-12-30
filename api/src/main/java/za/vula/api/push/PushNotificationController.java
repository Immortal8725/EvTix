package za.vula.api.push;

import jakarta.servlet.http.HttpServletRequest;
import java.util.Map;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import za.vula.api.security.AuthUser;

/** Browser Web Push subscriptions. Every route needs a signed-in user (not in HttpAccess.PUBLIC_*). */
@RestController
@RequestMapping("/api/v1/push")
public class PushNotificationController {
	private final PushNotificationService push;

	public PushNotificationController(PushNotificationService push) {
		this.push = push;
	}

	/** { configured, publicKey } — configured=false and publicKey=null until VAPID_PUBLIC_KEY is set. */
	@GetMapping("/config")
	public Map<String, Object> config() {
		AuthUser.current();
		return push.config();
	}

	@GetMapping("/subscriptions/status")
	public Map<String, Object> status() {
		return push.status(AuthUser.current().id());
	}

	/** Body: the browser PushSubscription JSON { endpoint, keys: { p256dh, auth } }. */
	@PostMapping("/subscriptions")
	public Map<String, Object> subscribe(@RequestBody(required = false) Map<String, Object> body, HttpServletRequest request) {
		return push.subscribe(AuthUser.current().id(), body, request.getHeader("User-Agent"));
	}

	/** Body { endpoint } or ?endpoint= removes one browser; with neither, removes all of this user's browsers. */
	@DeleteMapping("/subscriptions")
	public Map<String, Object> unsubscribe(@RequestBody(required = false) Map<String, Object> body,
			@RequestParam(required = false) String endpoint) {
		Object ep = body != null && body.get("endpoint") != null ? body.get("endpoint") : endpoint;
		return push.unsubscribe(AuthUser.current().id(), ep);
	}
}
