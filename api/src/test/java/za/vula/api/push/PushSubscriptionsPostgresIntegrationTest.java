package za.vula.api.push;

import static org.junit.jupiter.api.Assertions.*;

import java.security.KeyPairGenerator;
import java.security.interfaces.ECPublicKey;
import java.security.spec.ECGenParameterSpec;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import za.vula.api.common.ApiException;

/**
 * Web Push subscriptions against a real Postgres migrated by Flyway (V1..V86, with V85 absent).
 * Needs VULA_TEST_DB_URL=jdbc:postgresql://127.0.0.1:55498/vula (user vula). Skipped without it.
 */
@SpringBootTest(properties = {
		"spring.datasource.url=${VULA_TEST_DB_URL}",
		"spring.datasource.username=${VULA_TEST_DB_USER:vula}",
		"spring.datasource.password=${VULA_TEST_DB_PASSWORD:}" })
@ActiveProfiles("dev")
@EnabledIfEnvironmentVariable(named = "VULA_TEST_DB_URL", matches = ".+")
class PushSubscriptionsPostgresIntegrationTest {
	@Autowired NamedParameterJdbcTemplate db;
	@Autowired PushNotificationService push;

	UUID newUser() {
		UUID id = UUID.randomUUID();
		String digits = String.valueOf(Math.abs(id.getLeastSignificantBits()) % 100000000L);
		String phone = "06" + "0".repeat(8 - digits.length()) + digits;
		db.update("INSERT INTO users (id, phone, first_name, role) VALUES (:id, :p, 'Push', 'buyer')",
				new MapSqlParameterSource("id", id).addValue("p", phone));
		return id;
	}

	static String b64(byte[] b) {
		return Base64.getUrlEncoder().withoutPadding().encodeToString(b);
	}

	static Map<String, Object> subscription(String endpoint) throws Exception {
		KeyPairGenerator g = KeyPairGenerator.getInstance("EC");
		g.initialize(new ECGenParameterSpec("secp256r1"));
		byte[] pub = PushNotificationService.encodePoint((ECPublicKey) g.generateKeyPair().getPublic());
		byte[] auth = new byte[16];
		auth[0] = 42;
		return Map.of("endpoint", endpoint, "keys", Map.of("p256dh", b64(pub), "auth", b64(auth)));
	}

	@Test
	void flywayAppliedV86() {
		List<String> versions = db.queryForList("SELECT version FROM flyway_schema_history WHERE success AND version IS NOT NULL", Map.of(), String.class);
		assertTrue(versions.contains("84"), versions.toString());
		assertTrue(versions.contains("86"), versions.toString());
		Integer tables = db.queryForObject("SELECT COUNT(*) FROM information_schema.tables WHERE table_name = 'push_subscriptions'", Map.of(), Integer.class);
		assertEquals(1, tables);
	}

	@Test
	void subscribeStatusUnsubscribe() throws Exception {
		UUID user = newUser();
		assertEquals(false, push.status(user).get("subscribed"));
		assertEquals(0, push.status(user).get("count"));

		String ep1 = "https://fcm.googleapis.com/fcm/send/" + UUID.randomUUID();
		Map<String, Object> saved = push.subscribe(user, subscription(ep1), "Mozilla/5.0 Test");
		assertEquals(true, saved.get("saved"));
		assertEquals(true, saved.get("subscribed"));
		assertEquals(1, saved.get("count"));

		// Same endpoint again is an upsert, not a duplicate.
		push.subscribe(user, subscription(ep1), "Mozilla/5.0 Test 2");
		assertEquals(1, push.status(user).get("count"));

		String ep2 = "https://updates.push.services.mozilla.com/wpush/v2/" + UUID.randomUUID();
		push.subscribe(user, subscription(ep2), null);
		assertEquals(2, push.status(user).get("count"));

		// Another user cannot remove this user's endpoint.
		UUID other = newUser();
		assertEquals(0, push.unsubscribe(other, ep1).get("removed"));
		assertEquals(2, push.status(user).get("count"));

		Map<String, Object> removed = push.unsubscribe(user, ep1);
		assertEquals(1, removed.get("removed"));
		assertEquals(1, removed.get("count"));

		Map<String, Object> all = push.unsubscribe(user, null);
		assertEquals(1, all.get("removed"));
		assertEquals(false, all.get("subscribed"));
		assertEquals(0, all.get("count"));
	}

	@Test
	void endpointMovesToTheUserWhoSignedInLast() throws Exception {
		UUID a = newUser();
		UUID b = newUser();
		String ep = "https://fcm.googleapis.com/fcm/send/" + UUID.randomUUID();
		push.subscribe(a, subscription(ep), null);
		push.subscribe(b, subscription(ep), null);
		assertEquals(0, push.status(a).get("count"));
		assertEquals(1, push.status(b).get("count"));
	}

	@Test
	void rejectsInvalidSubscriptions() throws Exception {
		UUID user = newUser();
		Map<String, Object> good = subscription("https://fcm.googleapis.com/fcm/send/" + UUID.randomUUID());
		assertThrows(ApiException.class, () -> push.subscribe(user, null, null));
		assertThrows(ApiException.class, () -> push.subscribe(user, Map.of("endpoint", "http://insecure.example/x", "keys", good.get("keys")), null));
		assertThrows(ApiException.class, () -> push.subscribe(user, Map.of("endpoint", good.get("endpoint")), null));
		assertThrows(ApiException.class, () -> push.subscribe(user,
				Map.of("endpoint", good.get("endpoint"), "keys", Map.of("p256dh", "AAAA", "auth", "AAAA")), null));
		assertEquals(0, push.status(user).get("count"));
	}

	@Test
	void configIsGracefulAndPushHookNoOpsWithoutVapid() {
		Map<String, Object> cfg = push.config();
		assertEquals(false, cfg.get("configured"));
		assertNull(cfg.get("publicKey"));
		assertDoesNotThrow(() -> push.notifyUser(newUser(), "Azantix RSVP", "body", "/rsvp/x"));
	}

	@Test
	void deletingTheUserCascadesSubscriptions() throws Exception {
		UUID user = newUser();
		push.subscribe(user, subscription("https://fcm.googleapis.com/fcm/send/" + UUID.randomUUID()), null);
		db.update("DELETE FROM user_profiles WHERE user_id = :u", new MapSqlParameterSource("u", user));
		db.update("DELETE FROM users WHERE id = :u", new MapSqlParameterSource("u", user));
		assertEquals(0, push.status(user).get("count"));
	}
}
