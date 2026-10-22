package za.vula.api.common;

import static org.junit.jupiter.api.Assertions.*;

import java.math.BigDecimal;
import org.junit.jupiter.api.Test;

class GeoRadiusTest {
	// Pretoria CBD and Johannesburg CBD are about 54 km apart.
	static final double PTA_LAT = -25.7479, PTA_LNG = 28.2293, JHB_LAT = -26.2041, JHB_LNG = 28.0473;

	@Test
	void haversineMatchesKnownDistance() {
		double d = GeoRadius.km(PTA_LAT, PTA_LNG, JHB_LAT, JHB_LNG);
		assertTrue(d > 52 && d < 56, "got " + d);
		assertEquals(0, GeoRadius.km(PTA_LAT, PTA_LNG, PTA_LAT, PTA_LNG), 1e-9);
	}

	@Test
	void radiusIsClamped() {
		assertEquals(200, GeoRadius.clampKm(5000.0));
		assertEquals(0.5, GeoRadius.clampKm(0.0));
		assertEquals(25, GeoRadius.clampKm(null));
		assertFalse(GeoRadius.validPoint(null, 28.0));
		assertFalse(GeoRadius.validPoint(-95.0, 28.0));
		assertTrue(GeoRadius.validPoint(PTA_LAT, PTA_LNG));
	}

	@Test
	void withinUsesBoxThenDistance() {
		var box = GeoRadius.box(PTA_LAT, PTA_LNG, 50);
		assertNull(GeoRadius.within(BigDecimal.valueOf(JHB_LAT), BigDecimal.valueOf(JHB_LNG), PTA_LAT, PTA_LNG, 50, box), "Joburg is outside 50 km");
		var big = GeoRadius.box(PTA_LAT, PTA_LNG, 60);
		Double d = GeoRadius.within(BigDecimal.valueOf(JHB_LAT), BigDecimal.valueOf(JHB_LNG), PTA_LAT, PTA_LNG, 60, big);
		assertNotNull(d);
		assertEquals(d, Math.round(d * 10) / 10.0);
		assertNull(GeoRadius.within(null, null, PTA_LAT, PTA_LNG, 60, big), "no coordinates");
		// A box corner is further than the radius: the haversine step must drop it.
		assertTrue(big.contains(PTA_LAT + 0.5, PTA_LNG + 0.55));
		assertNull(GeoRadius.within(BigDecimal.valueOf(PTA_LAT + 0.5), BigDecimal.valueOf(PTA_LNG + 0.55), PTA_LAT, PTA_LNG, 60, big));
	}
}
