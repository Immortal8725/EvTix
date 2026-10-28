package za.vula.api.attendance;

import static org.junit.jupiter.api.Assertions.*;

import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import za.vula.api.common.QrKeys;

class AttendanceRulesTest {
	static final String MASTER = "test-master-secret";
	static final UUID EVENT = UUID.fromString("11111111-2222-3333-4444-555555555555");
	static final UUID OTHER = UUID.fromString("99999999-2222-3333-4444-555555555555");

	@Test
	void venueCodeRotatesEvery15sAndExpires() {
		String key = QrKeys.eventKey(MASTER, EVENT);
		Instant t0 = Instant.ofEpochSecond(1_800_000_000L);
		long step = AttendanceRules.venueStep(t0);
		String code = AttendanceRules.venueCode(key, EVENT, step);
		assertTrue(code.startsWith("AZV1."));
		var p = AttendanceRules.parseVenue(code);
		assertTrue(AttendanceRules.venueValid(key, EVENT, p, t0));
		assertTrue(AttendanceRules.venueValid(key, EVENT, p, t0.plusSeconds(15)), "one step of skew");
		assertFalse(AttendanceRules.venueValid(key, EVENT, p, t0.plusSeconds(45)), "forwarded photo dies");
		assertNotEquals(code, AttendanceRules.venueCode(key, EVENT, step + 1));
	}

	@Test
	void venueCodeIsBoundToItsEventKey() {
		String key = QrKeys.eventKey(MASTER, EVENT);
		String otherKey = QrKeys.eventKey(MASTER, OTHER);
		Instant now = Instant.now();
		var p = AttendanceRules.parseVenue(AttendanceRules.venueCode(key, EVENT, AttendanceRules.venueStep(now)));
		assertFalse(AttendanceRules.venueValid(otherKey, OTHER, p, now));
		assertFalse(AttendanceRules.venueValid(otherKey, EVENT, p, now), "wrong key");
		String tampered = AttendanceRules.venueCode(key, EVENT, AttendanceRules.venueStep(now)).replaceAll(".$", "0");
		var tp = AttendanceRules.parseVenue(tampered);
		if (!tampered.equals(AttendanceRules.venueCode(key, EVENT, AttendanceRules.venueStep(now)))) {
			assertFalse(AttendanceRules.venueValid(key, EVENT, tp, now));
		}
		assertNull(AttendanceRules.parseVenue("junk"));
	}

	@Test
	void nfcTokenStaticPerEvent() {
		String key = QrKeys.eventKey(MASTER, EVENT);
		String tok = AttendanceRules.nfcToken(key, EVENT);
		assertTrue(AttendanceRules.nfcValid(key, EVENT, tok));
		assertFalse(AttendanceRules.nfcValid(key, OTHER, tok));
		assertFalse(AttendanceRules.nfcValid(key, EVENT, null));
	}

	@Test
	void locationFlagsButNeverMissingData() {
		// Wits Great Hall-ish
		double vLat = -26.1929, vLng = 28.0305;
		var near = AttendanceRules.locationFlag(vLat, vLng, 300, -26.1935, 28.0310, 20.0);
		assertFalse(near.flagged());
		var far = AttendanceRules.locationFlag(vLat, vLng, 300, -26.2041, 28.0473, 20.0); // ~2 km
		assertTrue(far.flagged());
		assertTrue(far.reason().contains("km"));
		var none = AttendanceRules.locationFlag(vLat, vLng, 300, null, null, null);
		assertFalse(none.flagged());
		assertNull(none.distanceM());
		var vague = AttendanceRules.locationFlag(vLat, vLng, 300, -26.1930, 28.0306, 5000.0);
		assertTrue(vague.flagged());
	}

	@Test
	void cardHashNormalisesAndHidesRaw() {
		String a = AttendanceRules.cardHash("04:a2:3b:9c");
		assertEquals(a, AttendanceRules.cardHash("04A23B9C"));
		assertEquals(64, a.length());
		assertFalse(a.contains("04A23B9C"));
		assertThrows(IllegalArgumentException.class, () -> AttendanceRules.cardHash("1"));
	}

	@Test
	void studentNumberAndCsvSafety() {
		assertEquals("219012345", AttendanceRules.normaliseStudentNumber(" 2190 12345 "));
		assertNull(AttendanceRules.normaliseStudentNumber("12;drop"));
		assertEquals("'=HYPERLINK(1)", AttendanceRules.csv("=HYPERLINK(1)"));
		assertEquals("\"a,b\"", AttendanceRules.csv("a,b"));
		assertTrue(AttendanceRules.INSTITUTIONS.contains("Wits"));
		assertTrue(AttendanceRules.INSTITUTIONS.stream().anyMatch(s -> s.contains("TVET")));
		assertEquals(50, AttendanceRules.clampRadius(1));
	}
}
