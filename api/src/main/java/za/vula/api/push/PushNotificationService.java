package za.vula.api.push;

import io.jsonwebtoken.Jwts;
import java.math.BigInteger;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.security.AlgorithmParameters;
import java.security.KeyFactory;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.SecureRandom;
import java.security.interfaces.ECPrivateKey;
import java.security.interfaces.ECPublicKey;
import java.security.spec.ECGenParameterSpec;
import java.security.spec.ECParameterSpec;
import java.security.spec.ECPoint;
import java.security.spec.ECPrivateKeySpec;
import java.security.spec.ECPublicKeySpec;
import java.time.Duration;
import java.time.Instant;
import java.util.Arrays;
import java.util.Base64;
import java.util.Date;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import javax.crypto.Cipher;
import javax.crypto.KeyAgreement;
import javax.crypto.Mac;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import za.vula.api.common.ApiException;

/**
 * Browser Web Push subscriptions (V86) and a delivery hook for in-app notifications.
 *
 * Off until VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY are set on the API. Until then subscriptions can still be
 * stored, {@link #config()} reports configured=false, and every push is a no-op, so in-app notifications keep
 * working exactly as before. Keys are read from the environment only and the private key is never logged or returned.
 */
@Service
public class PushNotificationService {
	private static final Logger log = LoggerFactory.getLogger(PushNotificationService.class);
	private static final SecureRandom RANDOM = new SecureRandom();
	private static final int MAX_ENDPOINT = 2048;
	private static final int MAX_SUBSCRIPTIONS_PER_USER = 10;

	private final NamedParameterJdbcTemplate db;
	private final String publicKey;
	private final String privateKey;
	private final String subject;
	private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();
	private final ExecutorService sender = Executors.newSingleThreadExecutor(r -> {
		Thread t = new Thread(r, "web-push-sender");
		t.setDaemon(true);
		return t;
	});

	public PushNotificationService(NamedParameterJdbcTemplate db,
			@Value("${VAPID_PUBLIC_KEY:}") String publicKey,
			@Value("${VAPID_PRIVATE_KEY:}") String privateKey,
			@Value("${VAPID_SUBJECT:mailto:hello@azantix.co.za}") String subject) {
		this.db = db;
		this.publicKey = publicKey == null ? "" : publicKey.trim();
		this.privateKey = privateKey == null ? "" : privateKey.trim();
		this.subject = subject == null || subject.isBlank() ? "mailto:hello@azantix.co.za" : subject.trim();
	}

	/** True only when both VAPID keys are present and look like valid P-256 keys. */
	public boolean configured() {
		if (publicKey.isEmpty() || privateKey.isEmpty()) return false;
		try {
			decodePublic(publicKey);
			decodePrivate(privateKey);
			return true;
		} catch (Exception e) {
			return false;
		}
	}

	public Map<String, Object> config() {
		Map<String, Object> out = new LinkedHashMap<>();
		boolean ok = configured();
		out.put("configured", ok);
		out.put("publicKey", ok ? publicKey : null);
		return out;
	}

	private static MapSqlParameterSource p() {
		return new MapSqlParameterSource();
	}

	// ---------- validation ----------

	public static String endpoint(Object raw) {
		String e = raw == null ? "" : String.valueOf(raw).trim();
		if (e.isEmpty() || e.length() > MAX_ENDPOINT) throw ApiException.bad("That push subscription endpoint does not look right");
		URI uri;
		try {
			uri = URI.create(e);
		} catch (IllegalArgumentException ex) {
			throw ApiException.bad("That push subscription endpoint does not look right");
		}
		if (!"https".equalsIgnoreCase(uri.getScheme()) || uri.getHost() == null || uri.getHost().isBlank() || uri.getUserInfo() != null) {
			throw ApiException.bad("Push subscription endpoints must be secure https:// links");
		}
		return e;
	}

	static String key(Object raw, String name, int expectedBytes) {
		String k = raw == null ? "" : String.valueOf(raw).trim();
		if (k.isEmpty() || k.length() > 256 || !k.matches("[A-Za-z0-9_\\-]+={0,2}")) {
			throw ApiException.bad("That push subscription " + name + " key does not look right");
		}
		byte[] bytes;
		try {
			bytes = Base64.getUrlDecoder().decode(k.replace("=", ""));
		} catch (IllegalArgumentException ex) {
			throw ApiException.bad("That push subscription " + name + " key does not look right");
		}
		if (bytes.length != expectedBytes) throw ApiException.bad("That push subscription " + name + " key does not look right");
		if ("p256dh".equals(name) && bytes[0] != 0x04) throw ApiException.bad("That push subscription p256dh key does not look right");
		return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
	}

	static String userAgent(Object raw) {
		if (raw == null) return null;
		String ua = String.valueOf(raw).trim().replaceAll("[\\p{Cntrl}]", "");
		if (ua.isEmpty()) return null;
		return ua.length() > 300 ? ua.substring(0, 300) : ua;
	}

	// ---------- subscriptions ----------

	/** Saves or refreshes this browser's subscription for the current user. An endpoint moves to whoever signed in last on it. */
	public Map<String, Object> subscribe(UUID userId, Map<String, Object> body, String headerUserAgent) {
		Map<String, Object> b = body == null ? Map.of() : body;
		Object keysRaw = b.get("keys");
		Map<?, ?> keys = keysRaw instanceof Map<?, ?> m ? m : Map.of();
		String ep = endpoint(b.get("endpoint"));
		String p256dh = key(keys.get("p256dh") != null ? keys.get("p256dh") : b.get("p256dh"), "p256dh", 65);
		String auth = key(keys.get("auth") != null ? keys.get("auth") : b.get("auth"), "auth", 16);
		String ua = userAgent(b.get("userAgent") != null ? b.get("userAgent") : headerUserAgent);
		db.update("""
				INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth, user_agent)
				VALUES (:u, :e, :p, :a, :ua)
				ON CONFLICT (endpoint) DO UPDATE
				  SET user_id = :u, p256dh = :p, auth = :a, user_agent = :ua, updated_at = NOW()
				""", p().addValue("u", userId).addValue("e", ep).addValue("p", p256dh).addValue("a", auth).addValue("ua", ua));
		// Keep only the most recent devices per person.
		db.update("""
				DELETE FROM push_subscriptions WHERE user_id = :u AND id NOT IN (
				  SELECT id FROM push_subscriptions WHERE user_id = :u ORDER BY updated_at DESC LIMIT :n)
				""", p().addValue("u", userId).addValue("n", MAX_SUBSCRIPTIONS_PER_USER));
		Map<String, Object> out = new LinkedHashMap<>(status(userId));
		out.put("saved", true);
		out.put("configured", configured());
		return out;
	}

	public Map<String, Object> status(UUID userId) {
		Integer count = db.queryForObject("SELECT COUNT(*) FROM push_subscriptions WHERE user_id = :u", p().addValue("u", userId), Integer.class);
		int c = count == null ? 0 : count;
		Map<String, Object> out = new LinkedHashMap<>();
		out.put("subscribed", c > 0);
		out.put("count", c);
		return out;
	}

	/** Removes one endpoint of the current user, or all of them when no endpoint is given. */
	public Map<String, Object> unsubscribe(UUID userId, Object rawEndpoint) {
		int removed;
		if (rawEndpoint == null || String.valueOf(rawEndpoint).isBlank()) {
			removed = db.update("DELETE FROM push_subscriptions WHERE user_id = :u", p().addValue("u", userId));
		} else {
			String ep = String.valueOf(rawEndpoint).trim();
			if (ep.length() > MAX_ENDPOINT) throw ApiException.bad("That push subscription endpoint does not look right");
			removed = db.update("DELETE FROM push_subscriptions WHERE user_id = :u AND endpoint = :e",
					p().addValue("u", userId).addValue("e", ep));
		}
		Map<String, Object> out = new LinkedHashMap<>(status(userId));
		out.put("removed", removed);
		return out;
	}

	// ---------- delivery hook ----------

	/**
	 * Called alongside in-app notifications. Never throws and never blocks the caller: when VAPID keys are not
	 * configured (or the table is missing) it quietly does nothing.
	 */
	public void notifyUser(UUID userId, String title, String body, String link) {
		if (userId == null || !configured()) return;
		try {
			sender.execute(() -> {
				try {
					sendNow(userId, title, body, link);
				} catch (Exception e) {
					log.debug("Web push skipped: {}", e.getClass().getSimpleName());
				}
			});
		} catch (RuntimeException ignored) {
			// Executor shut down; in-app notification already stored.
		}
	}

	/** Sends to every browser this person subscribed. Returns how many push services accepted. */
	int sendNow(UUID userId, String title, String body, String link) {
		if (!configured()) return 0;
		List<Map<String, Object>> subs;
		try {
			subs = db.queryForList("SELECT endpoint, p256dh, auth FROM push_subscriptions WHERE user_id = :u", p().addValue("u", userId));
		} catch (RuntimeException e) {
			return 0;
		}
		if (subs.isEmpty()) return 0;
		String payload = payload(title, body, link);
		int ok = 0;
		for (Map<String, Object> s : subs) {
			String ep = String.valueOf(s.get("endpoint"));
			try {
				byte[] encrypted = encrypt(payload.getBytes(StandardCharsets.UTF_8),
						b64(String.valueOf(s.get("p256dh"))), b64(String.valueOf(s.get("auth"))), randomBytes(16), ephemeral());
				HttpRequest req = HttpRequest.newBuilder(URI.create(ep))
						.timeout(Duration.ofSeconds(10))
						.header("Authorization", vapidHeader(ep))
						.header("Content-Encoding", "aes128gcm")
						.header("Content-Type", "application/octet-stream")
						.header("TTL", "86400")
						.header("Urgency", "normal")
						.POST(HttpRequest.BodyPublishers.ofByteArray(encrypted))
						.build();
				int code = http.send(req, HttpResponse.BodyHandlers.discarding()).statusCode();
				if (code >= 200 && code < 300) ok++;
				else if (code == 404 || code == 410) db.update("DELETE FROM push_subscriptions WHERE endpoint = :e", p().addValue("e", ep));
			} catch (InterruptedException ie) {
				Thread.currentThread().interrupt();
				return ok;
			} catch (Exception e) {
				log.debug("Web push delivery failed: {}", e.getClass().getSimpleName());
			}
		}
		return ok;
	}

	static String payload(String title, String body, String link) {
		String safeLink = link != null && link.startsWith("/") && !link.startsWith("//") ? link : "/account/notifications";
		return "{\"title\":" + json(title == null || title.isBlank() ? "Azantix" : title)
				+ ",\"body\":" + json(body == null ? "" : body)
				+ ",\"link\":" + json(safeLink) + "}";
	}

	static String json(String s) {
		StringBuilder sb = new StringBuilder("\"");
		for (char c : s.toCharArray()) {
			switch (c) {
				case '"' -> sb.append("\\\"");
				case '\\' -> sb.append("\\\\");
				case '\n' -> sb.append("\\n");
				case '\r' -> sb.append("\\r");
				case '\t' -> sb.append("\\t");
				default -> {
					if (c < 0x20) sb.append(String.format("\\u%04x", (int) c));
					else sb.append(c);
				}
			}
		}
		return sb.append('"').toString();
	}

	String vapidHeader(String endpoint) throws Exception {
		URI u = URI.create(endpoint);
		String aud = u.getScheme() + "://" + u.getHost() + (u.getPort() > 0 ? ":" + u.getPort() : "");
		String jwt = Jwts.builder().audience().add(aud).and()
				.expiration(Date.from(Instant.now().plus(Duration.ofHours(12))))
				.claim("sub", subject)
				.signWith(decodePrivate(privateKey), Jwts.SIG.ES256).compact();
		return "vapid t=" + jwt + ", k=" + publicKey;
	}

	// ---------- RFC 8291 / RFC 8188 aes128gcm ----------

	static KeyPair ephemeral() throws Exception {
		KeyPairGenerator g = KeyPairGenerator.getInstance("EC");
		g.initialize(new ECGenParameterSpec("secp256r1"));
		return g.generateKeyPair();
	}

	static byte[] randomBytes(int n) {
		byte[] b = new byte[n];
		RANDOM.nextBytes(b);
		return b;
	}

	static byte[] b64(String s) {
		return Base64.getUrlDecoder().decode(s.replace("=", ""));
	}

	static ECParameterSpec p256() throws Exception {
		AlgorithmParameters params = AlgorithmParameters.getInstance("EC");
		params.init(new ECGenParameterSpec("secp256r1"));
		return params.getParameterSpec(ECParameterSpec.class);
	}

	static ECPublicKey publicFromPoint(byte[] uncompressed) throws Exception {
		if (uncompressed.length != 65 || uncompressed[0] != 0x04) throw new IllegalArgumentException("bad point");
		BigInteger x = new BigInteger(1, Arrays.copyOfRange(uncompressed, 1, 33));
		BigInteger y = new BigInteger(1, Arrays.copyOfRange(uncompressed, 33, 65));
		return (ECPublicKey) KeyFactory.getInstance("EC").generatePublic(new ECPublicKeySpec(new ECPoint(x, y), p256()));
	}

	static ECPublicKey decodePublic(String key) throws Exception {
		return publicFromPoint(b64(key));
	}

	static ECPrivateKey decodePrivate(String key) throws Exception {
		byte[] d = b64(key);
		if (d.length != 32) throw new IllegalArgumentException("bad scalar");
		return (ECPrivateKey) KeyFactory.getInstance("EC").generatePrivate(new ECPrivateKeySpec(new BigInteger(1, d), p256()));
	}

	static byte[] encodePoint(ECPublicKey k) {
		byte[] out = new byte[65];
		out[0] = 0x04;
		copyFixed(k.getW().getAffineX(), out, 1);
		copyFixed(k.getW().getAffineY(), out, 33);
		return out;
	}

	private static void copyFixed(BigInteger v, byte[] out, int offset) {
		byte[] b = v.toByteArray();
		int start = b.length > 32 ? b.length - 32 : 0;
		int len = b.length - start;
		System.arraycopy(b, start, out, offset + 32 - len, len);
	}

	static byte[] hmac(byte[] key, byte[] data) throws Exception {
		Mac mac = Mac.getInstance("HmacSHA256");
		mac.init(new SecretKeySpec(key.length == 0 ? new byte[32] : key, "HmacSHA256"));
		return mac.doFinal(data);
	}

	static byte[] concat(byte[]... parts) {
		int n = 0;
		for (byte[] p : parts) n += p.length;
		byte[] out = new byte[n];
		int o = 0;
		for (byte[] p : parts) {
			System.arraycopy(p, 0, out, o, p.length);
			o += p.length;
		}
		return out;
	}

	/** Encrypts a payload for one subscription (RFC 8291, aes128gcm content coding). */
	static byte[] encrypt(byte[] plaintext, byte[] uaPublic, byte[] authSecret, byte[] salt, KeyPair asKeyPair) throws Exception {
		KeyAgreement ka = KeyAgreement.getInstance("ECDH");
		ka.init(asKeyPair.getPrivate());
		ka.doPhase(publicFromPoint(uaPublic), true);
		byte[] ecdhSecret = ka.generateSecret();
		byte[] asPublic = encodePoint((ECPublicKey) asKeyPair.getPublic());

		byte[] prkKey = hmac(authSecret, ecdhSecret);
		byte[] keyInfo = concat("WebPush: info\0".getBytes(StandardCharsets.US_ASCII), uaPublic, asPublic, new byte[] { 1 });
		byte[] ikm = hmac(prkKey, keyInfo);

		byte[] prk = hmac(salt, ikm);
		byte[] cek = Arrays.copyOf(hmac(prk, concat("Content-Encoding: aes128gcm\0".getBytes(StandardCharsets.US_ASCII), new byte[] { 1 })), 16);
		byte[] nonce = Arrays.copyOf(hmac(prk, concat("Content-Encoding: nonce\0".getBytes(StandardCharsets.US_ASCII), new byte[] { 1 })), 12);

		byte[] padded = concat(plaintext, new byte[] { 2 });
		Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
		cipher.init(Cipher.ENCRYPT_MODE, new SecretKeySpec(cek, "AES"), new GCMParameterSpec(128, nonce));
		byte[] ciphertext = cipher.doFinal(padded);

		int rs = 4096;
		byte[] header = concat(salt, new byte[] { (byte) (rs >>> 24), (byte) (rs >>> 16), (byte) (rs >>> 8), (byte) rs },
				new byte[] { 65 }, asPublic);
		return concat(header, ciphertext);
	}

}
