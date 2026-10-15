package za.vula.api;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.math.BigDecimal;
import org.junit.jupiter.api.Test;
import za.vula.api.common.ApiException;
import za.vula.api.common.VendorRules;

class VendorRulesTest {
	@Test
	void tradesCoverEventSuppliersAndKeepOldOnes() {
		for (String t : new String[] {"sound", "security", "lighting", "bar", "power", "toilets", "tents", "catering"}) {
			assertEquals(t, VendorRules.trade(t.toUpperCase()));
		}
		assertThrows(ApiException.class, () -> VendorRules.trade("plumbing"));
		assertThrows(ApiException.class, () -> VendorRules.trade(null));
	}

	@Test
	void amountsAreRandAndBounded() {
		assertEquals(new BigDecimal("16500.00"), VendorRules.amount("R16 500", "Quote"));
		assertEquals(new BigDecimal("1200.50"), VendorRules.amount("1,200.50", "Quote"));
		assertThrows(ApiException.class, () -> VendorRules.amount("0", "Quote"));
		assertThrows(ApiException.class, () -> VendorRules.amount("-5", "Quote"));
		assertThrows(ApiException.class, () -> VendorRules.amount("abc", "Quote"));
		assertThrows(ApiException.class, () -> VendorRules.amount("20000000", "Quote"));
	}

	@Test
	void profileFields() {
		assertEquals("4123456789", VendorRules.vat("412 345 6789"));
		assertNull(VendorRules.vat(""));
		assertThrows(ApiException.class, () -> VendorRules.vat("5123456789"));
		assertEquals("https://braamsound.co.za", VendorRules.website("https://braamsound.co.za"));
		assertThrows(ApiException.class, () -> VendorRules.website("http://braamsound.co.za"));
		assertThrows(ApiException.class, () -> VendorRules.website("https://user@evil.example"));
		assertThrows(ApiException.class, () -> VendorRules.name("A"));
		assertThrows(ApiException.class, () -> VendorRules.teamSize("0"));
		assertEquals(12, VendorRules.teamSize("12"));
		assertTrue(VendorRules.text("x".repeat(10), 10).length() == 10);
		assertThrows(ApiException.class, () -> VendorRules.text("x".repeat(11), 10));
	}

	@Test
	void onlySubmittedBidsOnOpenBriefsChange() {
		assertDoesNotThrow(() -> VendorRules.editable("submitted", "open"));
		assertThrows(ApiException.class, () -> VendorRules.editable("awarded", "awarded"));
		assertThrows(ApiException.class, () -> VendorRules.editable("submitted", "awarded"));
		assertThrows(ApiException.class, () -> VendorRules.editable("withdrawn", "open"));
	}
}
