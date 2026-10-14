package za.vula.api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import za.vula.api.common.QrKeys;
import za.vula.api.common.Util;

class QrKeysTest {
	static final String MASTER = "azantix-test-master-secret-0123456789";
	static final String EVENT = "11111111-1111-4111-8111-111111111111";
	static final String TICKET = "22222222-2222-4222-8222-222222222222";

	@Test
	void derivationMatchesTheSharedTestVector() {
		// Same vector as scan/qrkeys_test.go and RFC 5869 HKDF-SHA256 (checked with Python cryptography).
		assertEquals("2caf3e4cabbc72a982eb010ecb5d7c296781ee17e9b3d9116631446737273748", QrKeys.eventKey(MASTER, EVENT));
		String qr = QrKeys.payload(MASTER, TICKET, EVENT, "seed-abc", 3);
		assertEquals("VULA2." + TICKET + "|" + EVENT + "|seed-abc|3."
				+ "3a5db0fe703d24e98166008ef8a9add4444134c9d33564009cae72e7dde478a5", qr);
	}

	@Test
	void everyEventHasItsOwnKeyAndTheMasterIsNeverTheKey() {
		String a = QrKeys.eventKey(MASTER, EVENT);
		String b = QrKeys.eventKey(MASTER, UUID.randomUUID().toString());
		assertNotEquals(a, b);
		assertNotEquals(MASTER, a);
		assertFalse(a.contains(MASTER));
		assertEquals(a, QrKeys.eventKey(MASTER, EVENT.toUpperCase()), "event ids are case-insensitive UUIDs");
	}

	@Test
	void aKeyFromOneEventCannotSignAnotherEventsTicket() {
		UUID home = UUID.fromString(EVENT);
		UUID other = UUID.randomUUID();
		String data = QrKeys.data(TICKET, home.toString(), "seed-abc", 3);
		String stolenKeyOfOther = QrKeys.eventKey(MASTER, other);
		String forged = Util.hmacSha256(stolenKeyOfOther, data);
		assertFalse(QrKeys.verifyEvent(MASTER, home, data, forged));
		String genuine = Util.hmacSha256(QrKeys.eventKey(MASTER, home), data);
		assertTrue(QrKeys.verifyEvent(MASTER, home, data, genuine));
		assertTrue(QrKeys.verifyEvent(MASTER, home, data, genuine.toUpperCase()));
		assertFalse(QrKeys.verifyEvent(MASTER, home, data, null));
	}

	@Test
	void utilQrPayloadNoLongerSignsWithTheMaster() {
		String qr = Util.qrPayload(TICKET, EVENT, "seed-abc", 3, MASTER);
		assertTrue(qr.startsWith("VULA2."));
		String data = QrKeys.data(TICKET, EVENT, "seed-abc", 3);
		assertFalse(qr.endsWith(Util.hmacSha256(MASTER, data)));
	}

	@Test
	void legacyCodesOnlyDuringAnExplicitRolloutWindow() {
		Instant now = Instant.parse("2026-10-10T08:00:00Z");
		assertFalse(QrKeys.legacyAccepted(null, now));
		assertFalse(QrKeys.legacyAccepted("", now));
		assertFalse(QrKeys.legacyAccepted("not-a-date", now));
		assertFalse(QrKeys.legacyAccepted("2026-10-10T07:59:59Z", now));
		assertTrue(QrKeys.legacyAccepted("2026-10-10T12:00:00Z", now));
	}

	@Test
	void noMasterNoKey() {
		assertThrows(IllegalStateException.class, () -> QrKeys.eventKey("", EVENT));
		assertThrows(IllegalStateException.class, () -> QrKeys.eventKey(null, EVENT));
		assertThrows(IllegalArgumentException.class, () -> QrKeys.eventKey(MASTER, " "));
	}
}
