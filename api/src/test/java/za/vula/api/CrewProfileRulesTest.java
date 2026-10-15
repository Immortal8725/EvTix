package za.vula.api;

import static org.junit.jupiter.api.Assertions.*;

import org.junit.jupiter.api.Test;
import za.vula.api.common.CrewProfileRules;
import za.vula.api.common.CrewRules;

class CrewProfileRulesTest {
	@Test
	void securityNeedsPsira() {
		assertThrows(RuntimeException.class, () -> CrewProfileRules.psira(null, true));
		assertNull(CrewProfileRules.psira("", false));
		assertEquals("3412876", CrewProfileRules.psira("341 2876", true));
		assertThrows(RuntimeException.class, () -> CrewProfileRules.psira("ABC123", true));
	}

	@Test
	void coordinatesAreCoarseAndInSouthAfrica() {
		assertEquals("-26.19", CrewProfileRules.coarse("-26.18734", -35, -22, "Latitude").toPlainString());
		assertThrows(RuntimeException.class, () -> CrewProfileRules.coarse("51.5", -35, -22, "Latitude"));
	}

	@Test
	void distanceIsRoundedAndNeverZero() {
		double jhbToPta = CrewProfileRules.km(-26.20, 28.04, -25.75, 28.19);
		assertTrue(jhbToPta > 48 && jhbToPta < 55, "Johannesburg to Pretoria is about 52 km, got " + jhbToPta);
		assertEquals(1, CrewProfileRules.shownKm(0.2));
		assertEquals(52, CrewProfileRules.shownKm(51.6));
	}

	@Test
	void portfolioLinksMustBeHttps() {
		assertEquals("https://picsum.photos/1", CrewProfileRules.portfolioUrl("https://picsum.photos/1"));
		assertThrows(RuntimeException.class, () -> CrewProfileRules.portfolioUrl("http://x.co/a"));
		assertThrows(RuntimeException.class, () -> CrewProfileRules.portfolioUrl("javascript:alert(1)"));
		assertThrows(RuntimeException.class, () -> CrewProfileRules.portfolioUrl("https://user@evil.co/x"));
		assertThrows(RuntimeException.class, () -> CrewProfileRules.portfolioKind("exe"));
	}

	@Test
	void newSkillsAreKnown() {
		assertEquals("dj", CrewRules.role("DJ"));
		assertEquals("Camera operator", CrewRules.label("camera"));
		assertTrue(CrewRules.PORTFOLIO_SKILLS.contains("videographer"));
		assertThrows(RuntimeException.class, () -> CrewRules.role("astronaut"));
		assertEquals("company", CrewProfileRules.kind("Company"));
		assertThrows(RuntimeException.class, () -> CrewProfileRules.travelKm("0"));
	}
}
