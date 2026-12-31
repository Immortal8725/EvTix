package za.vula.api.push;

import static org.junit.jupiter.api.Assertions.*;

import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.interfaces.ECPrivateKey;
import java.security.interfaces.ECPublicKey;
import java.security.spec.ECGenParameterSpec;
import java.util.Arrays;
import java.util.Base64;
import java.util.Map;
import javax.crypto.Cipher;
import javax.crypto.KeyAgreement;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import za.vula.api.common.ApiException;

class PushNotificationRulesTest {
	static String b64(byte[] b) {
		return Base64.getUrlEncoder().withoutPadding().encodeToString(b);
	}

	static KeyPair ec() throws Exception {
		KeyPairGenerator g = KeyPairGenerator.getInstance("EC");
		g.initialize(new ECGenParameterSpec("secp256r1"));
		return g.generateKeyPair();
	}

	@Test
	void endpointMustBeHttps() {
		assertEquals("https://fcm.googleapis.com/fcm/send/abc", PushNotificationService.endpoint(" https://fcm.googleapis.com/fcm/send/abc "));
		for (Object bad : new Object[] { null, "", "http://example.com/push", "javascript:alert(1)", "https://", "ftp://x/y", "not a url" }) {
			assertThrows(ApiException.class, () -> PushNotificationService.endpoint(bad), String.valueOf(bad));
		}
	}

	@Test
	void keysMustBeCorrectLength() throws Exception {
		byte[] pub = PushNotificationService.encodePoint((ECPublicKey) ec().getPublic());
		assertEquals(b64(pub), PushNotificationService.key(b64(pub), "p256dh", 65));
		byte[] auth = new byte[16];
		auth[3] = 7;
		assertEquals(b64(auth), PushNotificationService.key(b64(auth), "auth", 16));
		assertThrows(ApiException.class, () -> PushNotificationService.key(b64(auth), "p256dh", 65));
		assertThrows(ApiException.class, () -> PushNotificationService.key("", "auth", 16));
		assertThrows(ApiException.class, () -> PushNotificationService.key("!!!not base64!!!", "auth", 16));
		assertThrows(ApiException.class, () -> PushNotificationService.key(null, "auth", 16));
	}

	@Test
	void configIsGracefulWithoutVapidKeys() {
		PushNotificationService none = new PushNotificationService((NamedParameterJdbcTemplate) null, "", "", "");
		assertFalse(none.configured());
		assertEquals(Map.of("configured", false), Map.of("configured", none.config().get("configured")));
		assertNull(none.config().get("publicKey"));
		PushNotificationService junk = new PushNotificationService(null, "not-a-key", "also-bad", "");
		assertFalse(junk.configured());
		assertNull(junk.config().get("publicKey"));
		// No-op when not configured: must not touch the database or throw.
		assertDoesNotThrow(() -> none.notifyUser(java.util.UUID.randomUUID(), "t", "b", "/x"));
		assertEquals(0, none.sendNow(java.util.UUID.randomUUID(), "t", "b", "/x"));
	}

	@Test
	void configReportsPublicKeyWhenConfigured() throws Exception {
		KeyPair vapid = ec();
		String pub = b64(PushNotificationService.encodePoint((ECPublicKey) vapid.getPublic()));
		byte[] d = ((ECPrivateKey) vapid.getPrivate()).getS().toByteArray();
		byte[] scalar = new byte[32];
		System.arraycopy(d, Math.max(0, d.length - 32), scalar, Math.max(0, 32 - d.length), Math.min(32, d.length));
		PushNotificationService svc = new PushNotificationService(null, pub, b64(scalar), "mailto:hello@azantix.co.za");
		assertTrue(svc.configured());
		assertEquals(pub, svc.config().get("publicKey"));
		String header = svc.vapidHeader("https://updates.push.services.mozilla.com/wpush/v2/abc");
		assertTrue(header.startsWith("vapid t="));
		assertTrue(header.endsWith(", k=" + pub));
		String jwt = header.substring("vapid t=".length(), header.indexOf(", k="));
		String claims = new String(Base64.getUrlDecoder().decode(jwt.split("\\.")[1]));
		assertTrue(claims.contains("https://updates.push.services.mozilla.com"), claims);
	}

	@Test
	void payloadEscapesJsonAndKeepsLinksSameSite() {
		String p = PushNotificationService.payload("Azantix RSVP", "@lerato responded \"GOING\" to Party", "/rsvp/party");
		assertEquals("{\"title\":\"Azantix RSVP\",\"body\":\"@lerato responded \\\"GOING\\\" to Party\",\"link\":\"/rsvp/party\"}", p);
		assertTrue(PushNotificationService.payload("t", "b", "https://evil.example").contains("\"link\":\"/account/notifications\""));
		assertTrue(PushNotificationService.payload("t", "b", "//evil.example").contains("\"link\":\"/account/notifications\""));
	}

	/** RFC 8291 Appendix A test vector. */
	@Test
	void encryptsRfc8291TestVector() throws Exception {
		byte[] plaintext = "When I grow up, I want to be a watermelon".getBytes();
		byte[] uaPublic = b64d("BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4");
		byte[] authSecret = b64d("BTBZMqHH6r4Tts7J_aSIgg");
		byte[] asPublic = b64d("BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8");
		byte[] asPrivate = b64d("yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw");
		byte[] salt = b64d("DGv6ra1nlYgDCS1FRnbzlw");

		java.security.KeyFactory kf = java.security.KeyFactory.getInstance("EC");
		ECPrivateKey priv = (ECPrivateKey) kf.generatePrivate(new java.security.spec.ECPrivateKeySpec(new java.math.BigInteger(1, asPrivate), PushNotificationService.p256()));
		KeyPair pair = new KeyPair(PushNotificationService.publicFromPoint(asPublic), priv);

		byte[] out = PushNotificationService.encrypt(plaintext, uaPublic, authSecret, salt, pair);
		String expected = "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN";
		assertEquals(expected, b64(out));
	}

	static byte[] b64d(String s) {
		return Base64.getUrlDecoder().decode(s);
	}
}
