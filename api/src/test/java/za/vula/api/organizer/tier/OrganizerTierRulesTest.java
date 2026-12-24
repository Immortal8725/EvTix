package za.vula.api.organizer.tier;

import static org.junit.jupiter.api.Assertions.*;

import java.lang.reflect.RecordComponent;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.Test;
import za.vula.api.organizer.tier.OrganizerTierRules.*;

class OrganizerTierRulesTest {

	private static final BasicMetrics SAMPLE_BASIC = new BasicMetrics(5, 4, 320L, 140L);
	private static final Tier1Insights SAMPLE_T1 = new Tier1Insights(
			List.of(new CityDemand("Pretoria", 180L, 12L, 8L)), 210L, 110L, 34.4, 2);
	private static final Tier2Insights SAMPLE_T2 = new Tier2Insights(
			List.of(new CategoryDemand("Amapiano", 240L, 150L)),
			List.of(new PeakTimeSlot("Friday", 18, 64L)),
			List.of(new SpendBand("R150 – R349", 180L, 56.3)),
			3.8,
			140L);
	private static final Tier3TrendRadar SAMPLE_T3 = new Tier3TrendRadar(
			List.of(new TrendingArea("Pretoria", "Amapiano", 310L, 88.5, 8L)),
			List.of(new CategoryDemand("Afro-Tech", 95L, 42L)),
			140L,
			true,
			true);

	@Test
	void freeTierCannotAccessPaidInsightsAndHasZeroPartnerShops() {
		OrganizerInsightsResponse res = OrganizerTierRules.gateInsights(
				Tier.FREE, "Pretoria", SAMPLE_BASIC, SAMPLE_T1, SAMPLE_T2, SAMPLE_T3);

		assertEquals("FREE", res.activeTier());
		assertEquals("NONE", res.emblem());
		assertNotNull(res.basic());

		assertTrue(res.tier1().locked());
		assertNull(res.tier1().data());
		assertEquals("TIER_1", res.tier1().requiredTier());

		assertTrue(res.tier2().locked());
		assertNull(res.tier2().data());
		assertEquals("TIER_2", res.tier2().requiredTier());

		assertTrue(res.tier3().locked());
		assertNull(res.tier3().data());
		assertEquals("TIER_3", res.tier3().requiredTier());

		assertFalse(OrganizerTierRules.canAttachPartnerShop(Tier.FREE, 0));
	}

	@Test
	void tier1UnlocksTier1InsightsOnlyAndCapsPartnerShopsAtTwo() {
		OrganizerInsightsResponse res = OrganizerTierRules.gateInsights(
				Tier.TIER_1, "", SAMPLE_BASIC, SAMPLE_T1, SAMPLE_T2, SAMPLE_T3);

		assertEquals("TIER_1", res.activeTier());
		assertEquals("SILVER_TICK", res.emblem());
		assertFalse(res.tier1().locked());
		assertNotNull(res.tier1().data());
		assertTrue(res.tier2().locked());
		assertNull(res.tier2().data());
		assertTrue(res.tier3().locked());
		assertNull(res.tier3().data());

		assertTrue(OrganizerTierRules.canAttachPartnerShop(Tier.TIER_1, 0));
		assertTrue(OrganizerTierRules.canAttachPartnerShop(Tier.TIER_1, 1));
		assertFalse(OrganizerTierRules.canAttachPartnerShop(Tier.TIER_1, 2));
	}

	@Test
	void tier2UnlocksAudienceInsightsAndUnlimitedPartnerShops() {
		OrganizerInsightsResponse res = OrganizerTierRules.gateInsights(
				Tier.TIER_2, "Johannesburg", SAMPLE_BASIC, SAMPLE_T1, SAMPLE_T2, SAMPLE_T3);

		assertEquals("TIER_2", res.activeTier());
		assertEquals("GOLD_TICK", res.emblem());
		assertFalse(res.tier1().locked());
		assertFalse(res.tier2().locked());
		assertNotNull(res.tier2().data());
		assertTrue(res.tier3().locked());
		assertNull(res.tier3().data());

		assertTrue(OrganizerTierRules.canAttachPartnerShop(Tier.TIER_2, 0));
		assertTrue(OrganizerTierRules.canAttachPartnerShop(Tier.TIER_2, 15));
	}

	@Test
	void tier3UnlocksTrendRadarAndCrownEmblem() {
		OrganizerInsightsResponse res = OrganizerTierRules.gateInsights(
				Tier.TIER_3, "", SAMPLE_BASIC, SAMPLE_T1, SAMPLE_T2, SAMPLE_T3);

		assertEquals("TIER_3", res.activeTier());
		assertEquals("CROWN_GOLD", res.emblem());
		assertFalse(res.tier1().locked());
		assertFalse(res.tier2().locked());
		assertFalse(res.tier3().locked());
		assertNotNull(res.tier3().data());
		assertTrue(res.tier3().data().featuredExploreEligible());
		assertTrue(res.tier3().data().reducedPlatformFeeActive());
		assertTrue(OrganizerTierRules.canAttachPartnerShop(Tier.TIER_3, 50));
	}

	@Test
	void expiredOrCanceledSubscriptionsDowngradeToFree() {
		OffsetDateTime now = OffsetDateTime.now();
		assertEquals(Tier.TIER_2, OrganizerTierRules.effectiveTier("TIER_2", "ACTIVE", now.plusDays(15), now));
		assertEquals(Tier.TIER_1, OrganizerTierRules.effectiveTier("TIER_1", "TRIAL", now.plusDays(5), now));
		assertEquals(Tier.FREE, OrganizerTierRules.effectiveTier("TIER_3", "ACTIVE", now.minusMinutes(1), now));
		assertEquals(Tier.FREE, OrganizerTierRules.effectiveTier("TIER_2", "CANCELED", now.plusDays(10), now));
		assertEquals(Tier.FREE, OrganizerTierRules.effectiveTier("TIER_3", "PAST_DUE", now.plusDays(10), now));
		assertEquals(Tier.FREE, OrganizerTierRules.effectiveTier(null, "ACTIVE", null, now));
	}

	@Test
	void popiaSafeguardNoPiiFieldsInInsightsDtos() {
		Set<String> forbiddenPii = Set.of(
				"email", "phone", "phoneNumber", "msisdn", "userId", "buyerId",
				"firstName", "lastName", "fullName", "address", "idNumber");
		List<Class<?>> dtoClasses = List.of(
				OrganizerInsightsResponse.class,
				BasicMetrics.class,
				CityDemand.class,
				Tier1Insights.class,
				CategoryDemand.class,
				PeakTimeSlot.class,
				SpendBand.class,
				Tier2Insights.class,
				TrendingArea.class,
				Tier3TrendRadar.class);

		for (Class<?> cls : dtoClasses) {
			for (RecordComponent rc : cls.getRecordComponents()) {
				String name = rc.getName();
				assertFalse(
						forbiddenPii.contains(name),
						"POPIA violation: PII field '" + name + "' found on " + cls.getSimpleName());
			}
		}
		assertTrue(OrganizerTierRules.POPIA_NOTICE.contains("POPIA"));
	}

	@Test
	void plansHaveExpectedZarPricingAndEmblems() {
		assertEquals(4, OrganizerTierRules.PLANS.size());
		assertEquals(0, Tier.FREE.monthlyPriceCents());
		assertEquals(14900, Tier.TIER_1.monthlyPriceCents());
		assertEquals(39900, Tier.TIER_2.monthlyPriceCents());
		assertEquals(89900, Tier.TIER_3.monthlyPriceCents());
		assertNull(Tier.parsePaidTierOrNull("FREE"));
		assertEquals(Tier.TIER_2, Tier.parsePaidTierOrNull("tier_2"));
	}
}
