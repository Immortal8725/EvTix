package za.vula.api.onsale;

import jakarta.servlet.http.HttpServletRequest;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.stereotype.Component;
import za.vula.api.common.ApiException;
import za.vula.api.common.Util;
import za.vula.api.config.VulaProperties;
import za.vula.api.domain.Event;
import za.vula.api.ops.RateWindow;

/**
 * Bot protection for the waiting room and checkout of big on-sales:
 * <ul>
 * <li>a signed per-device token (X-Device-Token) that the app gets once and sends with join and checkout;</li>
 * <li>rate limits per device, per account and per network address;</li>
 * <li>optional Cloudflare Turnstile check on joining (on when TURNSTILE_SECRET is set).</li>
 * </ul>
 */
@Component
public class BotGuard {
	public static final int JOINS_PER_MIN_DEVICE = 6, ACTIONS_PER_MIN_USER = 30, ACTIONS_PER_MIN_IP = 120;
	private static final long TOKEN_DAYS = 30;
	private final String key;
	private final String turnstile = System.getenv("TURNSTILE_SECRET");
	private final Map<String, RateWindow> windows = new ConcurrentHashMap<>();
	private final Map<String, Long> humanDevices = new ConcurrentHashMap<>();
	private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(3)).build();

	public BotGuard(VulaProperties props) {
		this.key = Util.hmacSha256(props.qr().hmacSecret() == null ? "dev" : props.qr().hmacSecret(), "device-token-v1");
	}

	public Map<String, Object> issue() {
		String id = UUID.randomUUID().toString();
		long at = System.currentTimeMillis() / 1000;
		return Map.of("deviceToken", sign(id, at), "turnstile", turnstileOn());
	}

	String sign(String id, long at) {
		String data = id + "." + at;
		return data + "." + Util.hmacSha256(key, data).substring(0, 32);
	}

	/** Returns the device id, or null when the token is missing, forged or expired. */
	public String verify(String token, long nowSec) {
		if (token == null) return null;
		String[] p = token.split("\\.");
		if (p.length != 3) return null;
		long at;
		try {
			at = Long.parseLong(p[1]);
		} catch (NumberFormatException e) {
			return null;
		}
		if (nowSec - at > TOKEN_DAYS * 86400 || at > nowSec + 300) return null;
		String expect = Util.hmacSha256(key, p[0] + "." + p[1]).substring(0, 32);
		return java.security.MessageDigest.isEqual(expect.getBytes(StandardCharsets.UTF_8), p[2].getBytes(StandardCharsets.UTF_8)) ? p[0] : null;
	}

	public boolean turnstileOn() {
		return turnstile != null && !turnstile.isBlank();
	}

	public static String clientIp(HttpServletRequest req) {
		String cf = req.getHeader("CF-Connecting-IP");
		if (cf != null && !cf.isBlank()) return cf.trim();
		String f = req.getHeader("X-Forwarded-For");
		if (f != null && !f.isBlank()) {
			String[] parts = f.split(",");
			return parts[parts.length - 1].trim(); // the hop our own proxy added; the first entry can be forged
		}
		return req.getRemoteAddr();
	}

	boolean over(String bucket, int limit) {
		RateWindow w = windows.computeIfAbsent(bucket, k -> new RateWindow(60));
		long now = System.currentTimeMillis();
		w.hit(now);
		if (windows.size() > 200_000) windows.clear(); // memory guard under a flood
		return w.count(now) > limit;
	}

	/** Join or checkout on a big on-sale. Ordinary events are only rate-limited. */
	public void check(Event event, UUID userId, HttpServletRequest req, boolean joining) {
		String ip = clientIp(req);
		if (over("ip:" + ip, ACTIONS_PER_MIN_IP) || over("user:" + userId, ACTIONS_PER_MIN_USER)) {
			throw new ApiException(org.springframework.http.HttpStatus.TOO_MANY_REQUESTS, "Too many tries. Wait a minute; your place is kept.");
		}
		if (event == null || !event.isBigOnsale()) return;
		String device = verify(req.getHeader("X-Device-Token"), System.currentTimeMillis() / 1000);
		if (device == null) throw ApiException.forbidden("Update the app or refresh the page to join the waiting room");
		if (joining && over("dev:" + device, JOINS_PER_MIN_DEVICE)) {
			throw new ApiException(org.springframework.http.HttpStatus.TOO_MANY_REQUESTS, "Too many tries from this phone. Wait a minute.");
		}
		if (joining && turnstileOn() && !humanDevices.containsKey(device)) {
			if (!turnstileOk(req.getHeader("X-Turnstile-Token"), ip)) throw ApiException.forbidden("Please complete the check to show you're not a bot");
			humanDevices.put(device, System.currentTimeMillis());
		}
	}

	boolean turnstileOk(String token, String ip) {
		if (token == null || token.isBlank()) return false;
		try {
			String body = "secret=" + URLEncoder.encode(turnstile, StandardCharsets.UTF_8) + "&response="
					+ URLEncoder.encode(token, StandardCharsets.UTF_8) + "&remoteip=" + URLEncoder.encode(ip, StandardCharsets.UTF_8);
			HttpRequest r = HttpRequest.newBuilder(URI.create("https://challenges.cloudflare.com/turnstile/v0/siteverify"))
					.timeout(Duration.ofSeconds(5)).header("Content-Type", "application/x-www-form-urlencoded")
					.POST(HttpRequest.BodyPublishers.ofString(body)).build();
			return http.send(r, HttpResponse.BodyHandlers.ofString()).body().contains("\"success\":true");
		} catch (Exception e) {
			return true; // fail open: Cloudflare being down must not stop a sale; rate limits still apply
		}
	}
}
