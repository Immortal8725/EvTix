package za.vula.api.geonotify;

import static org.junit.jupiter.api.Assertions.*;

import io.jsonwebtoken.Jwts;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.Base64;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import za.vula.api.common.ApiException;
import za.vula.api.geonotify.NearbyAlertRules.Area;
import za.vula.api.geonotify.NearbyAlertRules.Line;
import za.vula.api.geonotify.NearbyAlertRules.Reason;
import za.vula.api.campus.CityCentroids;

class NearbyAlertRulesTest {
	// Union Buildings, Pretoria and Sandton City, Johannesburg (public landmarks, not people).
	static final double PTA_LAT = -25.7400, PTA_LNG = 28.2120;
	static final double SANDTON_LAT = -26.1076, SANDTON_LNG = 28.0567;

	@Test
	void keepsOnlyACoarseCell() {
		Area a = NearbyAlertRules.coarse(-25.741234, 28.213987);
		assertEquals(-25.75, a.cellLat(), 1e-9);
		assertEquals(28.20, a.cellLng(), 1e-9);
		// The cell is never more than ~3.9 km from the real point (half the diagonal of a 0.05 degree square).
		assertTrue(NearbyAlertRules.km(-25.741234, 28.213987, a.cellLat(), a.cellLng()) < 4);
		assertEquals("pretoria", a.city());
		assertEquals("Pretoria", a.label());
	}

	@Test
	void farFromAnyTownHasNoTownName() {
		Area karoo = NearbyAlertRules.coarse(-31.5, 23.0);
		assertNull(karoo.city());
		assertEquals("a new area", karoo.label());
	}

	@Test
	void firstAreaIsABaselineNotAMove() {
		Area pta = NearbyAlertRules.coarse(PTA_LAT, PTA_LNG);
		assertFalse(NearbyAlertRules.movedTo(null, pta));
	}

	@Test
	void newTownOrTwentyKmIsAMove() {
		Area pta = NearbyAlertRules.coarse(PTA_LAT, PTA_LNG);
		Area sandton = NearbyAlertRules.coarse(SANDTON_LAT, SANDTON_LNG);
		assertTrue(NearbyAlertRules.movedTo(pta, sandton));
		// A few km across town is not a move.
		Area hatfield = NearbyAlertRules.coarse(-25.7487, 28.2380);
		assertFalse(NearbyAlertRules.movedTo(pta, hatfield));
		// No town either side: distance decides.
		Area bush1 = new Area(null, -31.50, 23.00), bush2 = new Area(null, -31.50, 23.10), bush3 = new Area(null, -31.80, 23.00);
		assertFalse(NearbyAlertRules.movedTo(bush1, bush2));
		assertTrue(NearbyAlertRules.movedTo(bush1, bush3));
	}

	@Test
	void townAliasesMatch() {
		Area t = NearbyAlertRules.fromCity("Tshwane");
		assertEquals("pretoria", t.city());
		assertNull(NearbyAlertRules.fromCity("Atlantis on Mars"));
		assertTrue(CityCentroids.namesWithin(t.cellLat(), t.cellLng(), 30).contains("tshwane"));
		assertTrue(CityCentroids.namesWithin(t.cellLat(), t.cellLng(), 30).contains("centurion"));
		assertFalse(CityCentroids.namesWithin(t.cellLat(), t.cellLng(), 30).contains("cape town"));
	}

	@Test
	void radiusUsesPinThenTownCentre() {
		Area pta = NearbyAlertRules.coarse(PTA_LAT, PTA_LNG);
		assertTrue(NearbyAlertRules.inRadius(pta, 30, -25.86, 28.19, null));
		assertFalse(NearbyAlertRules.inRadius(pta, 30, SANDTON_LAT, SANDTON_LNG, "Pretoria"));
		// External Pretoria listings have no coordinates yet: their town centre counts.
		assertTrue(NearbyAlertRules.inRadius(pta, 30, null, null, "Pretoria"));
		assertTrue(NearbyAlertRules.inRadius(pta, 30, null, null, "Soshanguve"));
		assertFalse(NearbyAlertRules.inRadius(pta, 30, null, null, "Durban"));
		assertFalse(NearbyAlertRules.inRadius(pta, 30, null, null, "Unknown dorp"));
	}

	@Test
	void oneDigestPerAreaChangeAndThreeADay() {
		OffsetDateTime changed = OffsetDateTime.parse("2026-12-02T10:00:00+02:00");
		assertTrue(NearbyAlertRules.allowDigest(changed, null, 0));
		assertTrue(NearbyAlertRules.allowDigest(changed, changed.minusHours(3), 2));
		assertFalse(NearbyAlertRules.allowDigest(changed, changed.plusMinutes(1), 0), "already sent for this change");
		assertFalse(NearbyAlertRules.allowDigest(changed, null, 3), "daily cap");
		assertFalse(NearbyAlertRules.allowDigest(null, null, 0), "no area yet");
	}

	@Test
	void radiusAndCategoriesAreCleaned() {
		assertEquals(30, NearbyAlertRules.radiusKm(null));
		assertEquals(5, NearbyAlertRules.radiusKm(1));
		assertEquals(100, NearbyAlertRules.radiusKm("900"));
		assertThrows(IllegalArgumentException.class, () -> NearbyAlertRules.radiusKm("far"));
		assertEquals("music,comedy", NearbyAlertRules.categories(List.of("Music", " comedy", "music", "<script>")));
		assertEquals("", NearbyAlertRules.categories("anything"));
		assertTrue(NearbyAlertRules.categoryTicked("Music", "comedy,music"));
		assertFalse(NearbyAlertRules.categoryTicked("sports", "comedy,music"));
	}

	@Test
	void gateStaffAccountsAreNotBuyers() {
		assertTrue(NearbyAlertRules.eligibleRole("buyer"));
		assertTrue(NearbyAlertRules.eligibleRole("organizer"));
		assertFalse(NearbyAlertRules.eligibleRole("scanner"));
		assertFalse(NearbyAlertRules.eligibleRole("box_office"));
	}

	@Test
	void reasonOrderAndFollowSignals() {
		Map<String, Object> e = new HashMap<>();
		e.put("category", "music");
		assertNull(NearbyAlertService.reason(e, "", ""));
		assertEquals(Reason.CATEGORY, NearbyAlertService.reason(e, "music", ""));
		e.put("r_past", true);
		assertEquals(Reason.CATEGORY, NearbyAlertService.reason(e, "music", ""));
		assertEquals(Reason.PAST_CATEGORY, NearbyAlertService.reason(e, "", ""));
		e.put("activity", "choir");
		assertEquals(Reason.ACTIVITY, NearbyAlertService.reason(e, "", "choir,drama"));
		e.put("r_society", true);
		assertEquals(Reason.SOCIETY, NearbyAlertService.reason(e, "", ""));
		e.put("r_organiser", true);
		assertEquals(Reason.ORGANISER, NearbyAlertService.reason(e, "", ""));
		e.put("r_interested", true);
		assertEquals(Reason.INTERESTED, NearbyAlertService.reason(e, "", ""));
	}

	@Test
	void digestSaysTicketsSoldElsewhereForExternalListings() {
		Area pta = NearbyAlertRules.coarse(PTA_LAT, PTA_LNG);
		OffsetDateTime t = OffsetDateTime.parse("2026-12-12T17:00:00Z");
		List<Line> lines = List.of(
				new Line("NATANIËL", t, "Atterbury Theatre", "nataniel-abc", true, "Tickets on Seatme", Reason.ORGANISER),
				new Line("Campus Choir Night", t.plusDays(1), "Aula", "choir-night", false, null, Reason.SOCIETY));
		String body = NearbyAlertRules.body(pta, lines);
		assertTrue(body.startsWith("You're near Pretoria."));
		assertTrue(body.contains("NATANIËL · Sat 12 Dec, 19:00 · Atterbury Theatre · Tickets sold elsewhere (Tickets on Seatme) · an organiser you follow /events/nataniel-abc"), body);
		assertTrue(body.contains("Campus Choir Night · Sun 13 Dec, 19:00 · Aula · your society /events/choir-night"), body);
		assertFalse(body.contains("Campus Choir Night · Sun 13 Dec, 19:00 · Aula · Tickets sold elsewhere"));
		assertEquals("Near Pretoria: 2 events for you", NearbyAlertRules.title(pta, 2));
		assertEquals("NATANIËL (Tickets sold elsewhere) and 1 more", NearbyAlertRules.pushText(lines));
	}

	@Test
	void positionBodyNeedsAPointOrKnownTown() {
		assertNull(NearbyAlertService.area(Map.of("lat", "x", "lng", 28)));
		assertNull(NearbyAlertService.area(Map.of("lat", 200, "lng", 28)));
		assertEquals("pretoria", NearbyAlertService.area(Map.of("city", "Pretoria")).city());
		assertEquals(-25.75, NearbyAlertService.area(Map.of("lat", -25.7412, "lng", 28.2139)).cellLat(), 1e-9);
	}

	@Test
	void pushTokensAreChecked() {
		assertEquals("android", PushService.platform("Android"));
		assertThrows(ApiException.class, () -> PushService.platform("blackberry"));
		assertThrows(ApiException.class, () -> PushService.token("short"));
		assertThrows(ApiException.class, () -> PushService.token("abc def ghi jkl mno pqr stu"));
		assertEquals("fcm-token_abc:DEF-1234567890", PushService.token(" fcm-token_abc:DEF-1234567890 "));
		Map<String, Object> m = PushService.message("tok", "Near Pretoria: 1 event for you", "NATANIËL", null);
		assertTrue(m.toString().contains("/account/notifications"));
	}

	@Test
	void fcmAssertionIsSignedRs256WithTheMessagingScope() throws Exception {
		KeyPairGenerator g = KeyPairGenerator.getInstance("RSA");
		g.initialize(2048);
		KeyPair kp = g.generateKeyPair();
		String pem = "-----BEGIN PRIVATE KEY-----\\n" + Base64.getEncoder().encodeToString(kp.getPrivate().getEncoded())
				+ "\\n-----END PRIVATE KEY-----\\n";
		String jwt = PushService.assertion("test@example.iam.gserviceaccount.com", pem, "https://oauth2.googleapis.com/token",
				Instant.now());
		var claims = Jwts.parser().verifyWith(kp.getPublic()).build().parseSignedClaims(jwt).getPayload();
		assertEquals("test@example.iam.gserviceaccount.com", claims.getIssuer());
		assertEquals(PushService.SCOPE, claims.get("scope"));
		assertTrue(claims.getAudience().contains("https://oauth2.googleapis.com/token"));
	}

	@Test
	void pushIsOffWithoutKeys() {
		PushService off = new PushService(null, "", "");
		assertFalse(off.configured());
		assertEquals(0, off.send(java.util.UUID.randomUUID(), "t", "b", null));
	}
}
