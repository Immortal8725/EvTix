package za.vula.api.shop;

import static org.junit.jupiter.api.Assertions.*;

import org.junit.jupiter.api.Test;
import za.vula.api.common.ApiException;

class SectorRulesTest {
	@Test
	void fiveSectorsWithTheirSubcategories() {
		assertEquals(5, SectorRules.SECTORS.size());
		assertEquals(5, SectorRules.SUBCATEGORIES.get("events").size());
		assertEquals(5, SectorRules.SUBCATEGORIES.get("restaurants").size());
		assertEquals(6, SectorRules.SUBCATEGORIES.get("shops").size());
		assertTrue(SectorRules.SUBCATEGORIES.get("churches").contains("sunday-services"));
	}

	@Test
	void validatesSectorAndSubcategory() {
		assertNull(SectorRules.cleanSector(" "));
		assertEquals("restaurants", SectorRules.cleanSector(" Restaurants "));
		assertThrows(ApiException.class, () -> SectorRules.cleanSector("clubs"));
		assertEquals("shisanyama", SectorRules.cleanSubCategory("restaurants", "Shisanyama"));
		assertThrows(ApiException.class, () -> SectorRules.cleanSubCategory("shops", "shisanyama"));
		assertEquals("beauty-hair", SectorRules.cleanSubCategory(null, "beauty-hair"));
		assertThrows(ApiException.class, () -> SectorRules.cleanSubCategory(null, "unknown-sub"));
	}

	@Test
	void olderProfilesArePlacedAutomatically() {
		assertEquals("services", SectorRules.effectiveSector(null, "SERVICES", "DJ Spin", ""));
		assertEquals("services", SectorRules.effectiveSector(null, "CATERING", "Mama Catering", ""));
		assertEquals("shops", SectorRules.effectiveSector(null, "PRODUCTS", "Street Drip", "streetwear"));
		assertEquals("shops", SectorRules.effectiveSector(null, "FOOD_MENU", "Kota Kings", "kotas"));
		assertEquals("restaurants", SectorRules.effectiveSector(null, "FOOD_MENU", "Sky Lounge", "cocktails"));
		assertEquals("restaurants", SectorRules.effectiveSector("restaurants", "FOOD_MENU", "Kota Kings", ""));
		assertEquals("shisanyama", SectorRules.effectiveSubCategory("restaurants", null, "FOOD_MENU", "Kasi Shisanyama", ""));
		assertEquals("catering-decor", SectorRules.effectiveSubCategory("services", null, "CATERING", "Mama Catering", ""));
	}
}
