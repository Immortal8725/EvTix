package za.vula.api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import za.vula.api.common.ApiException;
import za.vula.api.shop.ShopRules;

class ShopAndPostRulesTest {

	@Test
	void urgentCateringFinderMatches300GuestsIn3HoursAndExcludesSlowOrSmallCaterers() {
		var urgentLarge = new ShopRules.ShopCapacity(30, 500, 24, true, 350, 3);
		var slowOnly = new ShopRules.ShopCapacity(30, 500, 24, false, null, null);
		var urgentSmall = new ShopRules.ShopCapacity(20, 150, 12, true, 100, 2);

		assertTrue(ShopRules.matchesCateringUrgent(urgentLarge, 300, 3, false));
		assertTrue(ShopRules.matchesCateringUrgent(urgentLarge, 300, 3, true));
		assertTrue(ShopRules.isUrgentMatch(urgentLarge, 300, 3));

		assertFalse(ShopRules.matchesCateringUrgent(slowOnly, 300, 3, false));
		assertFalse(ShopRules.matchesCateringUrgent(slowOnly, 300, 3, true));
		assertTrue(ShopRules.matchesCateringUrgent(slowOnly, 300, 24, false));

		assertFalse(ShopRules.matchesCateringUrgent(urgentSmall, 300, 3, false));
		assertTrue(ShopRules.matchesCateringUrgent(urgentSmall, 80, 3, true));
	}

	@Test
	void shopOwnershipAndSelfRatingAreEnforcedAndRatingAverageRecalculates() {
		UUID owner = UUID.randomUUID();
		UUID stranger = UUID.randomUUID();

		ShopRules.assertOwner(owner, owner, false);
		ShopRules.assertOwner(owner, stranger, true);
		ApiException forbidden = assertThrows(ApiException.class, () -> ShopRules.assertOwner(owner, stranger, false));
		assertEquals(403, forbidden.getStatus().value());

		ApiException selfRate = assertThrows(ApiException.class, () -> ShopRules.assertNotSelfRating(owner, owner));
		assertEquals(400, selfRate.getStatus().value());
		ShopRules.assertNotSelfRating(owner, stranger);

		assertThrows(ApiException.class, () -> ShopRules.requireStars(0));
		assertThrows(ApiException.class, () -> ShopRules.requireStars(6));
		assertEquals(5, ShopRules.requireStars(5));

		var summary = ShopRules.recalculateRating(List.of(5, 4, 5));
		assertEquals(new BigDecimal("4.67"), summary.avg());
		assertEquals(3, summary.count());
	}

	@Test
	void universalPostDerivesRoleBadgeOnServer() {
		assertEquals("CATERING", ShopRules.deriveRoleBadge("buyer", "CATERING", true));
		assertEquals("SERVICES", ShopRules.deriveRoleBadge("buyer", "SERVICES", true));
		assertEquals("SHOP", ShopRules.deriveRoleBadge("buyer", "FOOD_MENU", true));
		assertEquals("ORGANIZER", ShopRules.deriveRoleBadge("organizer", null, false));
		assertEquals("SHOP", ShopRules.deriveRoleBadge("buyer", null, true));
		assertEquals("MEMBER", ShopRules.deriveRoleBadge("buyer", null, false));
	}

	@Test
	void addonsAreSanitizedAndNegativePricesRejected() {
		var clean = ShopRules.sanitizeAddons(List.of(
				new ShopRules.ShopAddon("  Extra cheese  ", 1500),
				new ShopRules.ShopAddon("   ", 500)));
		assertEquals(1, clean.size());
		assertEquals("Extra cheese", clean.get(0).name());
		assertEquals(1500, clean.get(0).priceCents());

		assertThrows(ApiException.class, () -> ShopRules.sanitizeAddons(
				List.of(new ShopRules.ShopAddon("Invalid", -100))));
	}
}
