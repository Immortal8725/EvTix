package za.vula.api.common;

import static org.junit.jupiter.api.Assertions.*;

import org.junit.jupiter.api.Test;

class MapsLocationRulesTest {
	@Test
	void acceptsValidPointsAndBothEmpty() {
		assertDoesNotThrow(() -> MapsLocationRules.checkPoint(null, null));
		assertDoesNotThrow(() -> MapsLocationRules.checkPoint(-25.7479, 28.2293));
		assertDoesNotThrow(() -> MapsLocationRules.checkPoint(-90.0, 180.0));
		assertDoesNotThrow(() -> MapsLocationRules.checkPoint(90.0, -180.0));
	}

	@Test
	void rejectsHalfPinsAndOutOfRange() {
		assertEquals(400, assertThrows(ApiException.class, () -> MapsLocationRules.checkPoint(-25.7, null)).getStatus().value());
		assertEquals(400, assertThrows(ApiException.class, () -> MapsLocationRules.checkPoint(null, 28.2)).getStatus().value());
		assertThrows(ApiException.class, () -> MapsLocationRules.checkPoint(90.1, 28.2));
		assertThrows(ApiException.class, () -> MapsLocationRules.checkPoint(-25.7, -180.5));
		assertThrows(ApiException.class, () -> MapsLocationRules.checkPoint(Double.NaN, 28.2));
	}

	@Test
	void acceptsSafeGoogleMapsLinks() {
		for (String ok : new String[] {
				"https://maps.google.com/?q=-25.7,28.2",
				"https://www.google.com/maps/place/Loftus/@-25.75,28.22,17z",
				"https://google.com/maps",
				"https://maps.app.goo.gl/AbCdEf123",
				"https://goo.gl/maps/xyz",
				"https://g.page/my-venue" }) {
			assertEquals(ok, MapsLocationRules.cleanMapsUrl(ok));
		}
		assertNull(MapsLocationRules.cleanMapsUrl(null));
		assertNull(MapsLocationRules.cleanMapsUrl("   "));
	}

	@Test
	void rejectsUnsafeLinks() {
		for (String bad : new String[] {
				"http://maps.google.com/?q=1,2",
				"javascript:alert(1)",
				"https://www.google.com/search?q=maps",
				"https://evil.com/maps",
				"https://maps.google.com.evil.com/x",
				"https://goo.gl/other",
				"https://user@maps.google.com/x",
				"not a link" }) {
			ApiException ex = assertThrows(ApiException.class, () -> MapsLocationRules.cleanMapsUrl(bad), bad);
			assertEquals(400, ex.getStatus().value());
		}
	}
}
