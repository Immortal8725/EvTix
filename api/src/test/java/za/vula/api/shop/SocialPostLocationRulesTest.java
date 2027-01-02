package za.vula.api.shop;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;

class SocialPostLocationRulesTest {

	@Test
	void resolveCityFollowsExplicitVenueEventShopProfilePrecedence() {
		var r1 = SocialPostLocationRules.resolveCity("Joburg", "Pretoria", "Durban", "Cape Town", "Polokwane");
		assertEquals("Johannesburg", r1.city());
		assertEquals("manual", r1.source());

		var r2 = SocialPostLocationRules.resolveCity("", "Tshwane", "Durban", "Cape Town", "Polokwane");
		assertEquals("Pretoria", r2.city());
		assertEquals("venue", r2.source());

		var r3 = SocialPostLocationRules.resolveCity(null, null, "Port Elizabeth", "Cape Town", "Polokwane");
		assertEquals("Gqeberha", r3.city());
		assertEquals("event", r3.source());

		var r4 = SocialPostLocationRules.resolveCity(null, null, null, "Durban", "Polokwane");
		assertEquals("Durban", r4.city());
		assertEquals("shop", r4.source());

		var r5 = SocialPostLocationRules.resolveCity(null, null, null, "", "Cape Town");
		assertEquals("Cape Town", r5.city());
		assertEquals("profile", r5.source());

		var r6 = SocialPostLocationRules.resolveCity(null, null, null, null, "   ");
		assertEquals("", r6.city());
		assertNull(r6.source());
	}

	@Test
	void withinRadiusUsesSameCityRadiusRulesAsExplore() {
		double jhbLat = -26.2041, jhbLng = 28.0473;
		assertTrue(SocialPostLocationRules.withinRadius("Johannesburg", jhbLat, jhbLng, 40, "Johannesburg"));
		assertTrue(SocialPostLocationRules.withinRadius("Sandton", jhbLat, jhbLng, 40, "Johannesburg"));
		assertFalse(SocialPostLocationRules.withinRadius("Pretoria", jhbLat, jhbLng, 40, "Johannesburg"));
		assertTrue(SocialPostLocationRules.withinRadius("Pretoria", jhbLat, jhbLng, 100, "Johannesburg"));
		assertFalse(SocialPostLocationRules.withinRadius("", jhbLat, jhbLng, 40, "Johannesburg"));
		assertFalse(SocialPostLocationRules.withinRadius(null, jhbLat, jhbLng, 40, "Johannesburg"));
	}
}
