package za.vula.api.geonotify;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.jsonwebtoken.Jwts;
import java.security.KeyFactory;
import java.security.PrivateKey;
import java.security.spec.PKCS8EncodedKeySpec;
import java.time.Instant;
import java.util.Base64;
import java.util.Date;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;
import za.vula.api.common.ApiException;

/**
 * Push hook for Firebase Cloud Messaging (HTTP v1). Off until both FCM_PROJECT_ID and FCM_SERVICE_ACCOUNT_JSON are set
 * on the API; until then tokens are stored and every push is a no-op (the in-app inbox still gets the message).
 * The service-account JSON is read from the environment only and is never logged or returned.
 */
@Service
public class PushService {
	private static final Logger log = LoggerFactory.getLogger(PushService.class);
	static final String SCOPE = "https://www.googleapis.com/auth/firebase.messaging";
	public static final List<String> PLATFORMS = List.of("android", "ios", "web");
	private final NamedParameterJdbcTemplate db;
	private final String projectId;
	private final String serviceAccountJson;
	private final ObjectMapper mapper = new ObjectMapper();
	private final RestClient http = RestClient.create();
	private volatile String accessToken;
	private volatile Instant accessTokenUntil = Instant.EPOCH;

	public PushService(NamedParameterJdbcTemplate db, @Value("${FCM_PROJECT_ID:}") String projectId,
			@Value("${FCM_SERVICE_ACCOUNT_JSON:}") String serviceAccountJson) {
		this.db = db;
		this.projectId = projectId == null ? "" : projectId.trim();
		this.serviceAccountJson = serviceAccountJson == null ? "" : serviceAccountJson.trim();
	}

	public boolean configured() {
		return !projectId.isEmpty() && !serviceAccountJson.isEmpty();
	}

	private static MapSqlParameterSource p() {
		return new MapSqlParameterSource();
	}

	public static String platform(Object raw) {
		String p = raw == null ? "" : String.valueOf(raw).trim().toLowerCase(java.util.Locale.ROOT);
		if (!PLATFORMS.contains(p)) throw ApiException.bad("Platform must be android, ios or web");
		return p;
	}

	public static String token(Object raw) {
		String t = raw == null ? "" : String.valueOf(raw).trim();
		if (t.length() < 20 || t.length() > 4096 || !t.matches("[A-Za-z0-9_:\\-.]+")) throw ApiException.bad("That push token does not look right");
		return t;
	}

	/** A token moves to whoever signed in last on that device. */
	public void register(UUID userId, Object rawToken, Object rawPlatform) {
		String t = token(rawToken);
		String pl = platform(rawPlatform);
		db.update("INSERT INTO push_tokens(token, user_id, platform) VALUES (:t, :u, :p)"
				+ " ON CONFLICT (token) DO UPDATE SET user_id = :u, platform = :p, last_seen_at = now()",
				p().addValue("t", t).addValue("u", userId).addValue("p", pl));
	}

	public int unregister(UUID userId, Object rawToken) {
		if (rawToken == null) return db.update("DELETE FROM push_tokens WHERE user_id = :u", p().addValue("u", userId));
		return db.update("DELETE FROM push_tokens WHERE user_id = :u AND token = :t", p().addValue("u", userId).addValue("t", token(rawToken)));
	}

	/** Sends to every device of this person. Returns how many FCM accepted (0 when push is not configured). */
	public int send(UUID userId, String title, String body, String link) {
		if (!configured()) return 0;
		int ok = 0;
		for (String t : db.queryForList("SELECT token FROM push_tokens WHERE user_id = :u", p().addValue("u", userId), String.class)) {
			try {
				http.post().uri("https://fcm.googleapis.com/v1/projects/" + projectId + "/messages:send")
						.header("Authorization", "Bearer " + accessToken())
						.contentType(MediaType.APPLICATION_JSON)
						.body(message(t, title, body, link))
						.retrieve().toBodilessEntity();
				ok++;
			} catch (HttpClientErrorException.NotFound | HttpClientErrorException.BadRequest gone) {
				// UNREGISTERED or INVALID_ARGUMENT: the app was removed or the token rotated.
				db.update("DELETE FROM push_tokens WHERE token = :t", p().addValue("t", t));
			} catch (RuntimeException e) {
				log.warn("Push failed: {}", e.getClass().getSimpleName());
			}
		}
		return ok;
	}

	static Map<String, Object> message(String token, String title, String body, String link) {
		Map<String, Object> data = new LinkedHashMap<>();
		data.put("link", link == null ? "/account/notifications" : link);
		Map<String, Object> msg = new LinkedHashMap<>();
		msg.put("token", token);
		msg.put("notification", Map.of("title", title, "body", body));
		msg.put("data", data);
		return Map.of("message", msg);
	}

	private synchronized String accessToken() {
		if (accessToken != null && Instant.now().isBefore(accessTokenUntil)) return accessToken;
		try {
			JsonNode sa = mapper.readTree(serviceAccountJson);
			String tokenUri = sa.path("token_uri").asText("https://oauth2.googleapis.com/token");
			String assertion = assertion(sa.path("client_email").asText(), sa.path("private_key").asText(), tokenUri, Instant.now());
			LinkedMultiValueMap<String, String> form = new LinkedMultiValueMap<>();
			form.add("grant_type", "urn:ietf:params:oauth:grant-type:jwt-bearer");
			form.add("assertion", assertion);
			JsonNode r = mapper.readTree(http.post().uri(tokenUri).contentType(MediaType.APPLICATION_FORM_URLENCODED).body(form)
					.retrieve().body(String.class));
			accessToken = r.path("access_token").asText();
			accessTokenUntil = Instant.now().plusSeconds(Math.max(60, r.path("expires_in").asLong(3600) - 300));
			return accessToken;
		} catch (Exception e) {
			throw new IllegalStateException("FCM sign-in failed");
		}
	}

	/** The signed JWT Google swaps for an access token (RS256, one hour). */
	static String assertion(String clientEmail, String privateKeyPem, String tokenUri, Instant now) throws Exception {
		return Jwts.builder().issuer(clientEmail).audience().add(tokenUri).and().claim("scope", SCOPE)
				.issuedAt(Date.from(now)).expiration(Date.from(now.plusSeconds(3600)))
				.signWith(privateKey(privateKeyPem), Jwts.SIG.RS256).compact();
	}

	static PrivateKey privateKey(String pem) throws Exception {
		String b64 = pem.replace("\\n", "\n").replace("-----BEGIN PRIVATE KEY-----", "").replace("-----END PRIVATE KEY-----", "")
				.replaceAll("\\s", "");
		return KeyFactory.getInstance("RSA").generatePrivate(new PKCS8EncodedKeySpec(Base64.getDecoder().decode(b64)));
	}
}
