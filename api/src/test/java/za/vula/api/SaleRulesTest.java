package za.vula.api;

import static org.junit.jupiter.api.Assertions.*;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import org.junit.jupiter.api.Test;
import za.vula.api.common.ApiException;
import za.vula.api.domain.TicketType;
import za.vula.api.service.SaleRules;

class SaleRulesTest {
	static final OffsetDateTime NOW = OffsetDateTime.parse("2026-10-21T12:00:00+02:00");

	static TicketType ga(String type, String value, Integer cap) {
		TicketType t = new TicketType();
		t.setName("GA");
		t.setPrice(new BigDecimal("250"));
		t.setSaleType(type);
		t.setSaleValue(value == null ? null : new BigDecimal(value));
		t.setSaleStartsAt(NOW.minusHours(1));
		t.setSaleEndsAt(NOW.plusDays(2));
		t.setSaleCap(cap);
		return t;
	}

	@Test
	void percentAndRandOff() {
		assertEquals(new BigDecimal("187.50"), SaleRules.price(ga("percent", "25", null), NOW));
		assertEquals(new BigDecimal("180.00"), SaleRules.price(ga("fixed", "70", null), NOW));
	}

	@Test
	void normalPriceOutsideTheWindowAndTheBasePriceIsNeverTouched() {
		TicketType t = ga("fixed", "70", null);
		assertEquals(new BigDecimal("250.00"), SaleRules.price(t, NOW.plusDays(3)));
		assertEquals(new BigDecimal("250.00"), SaleRules.price(t, NOW.minusHours(2)));
		assertEquals(new BigDecimal("250"), t.getPrice());
	}

	@Test
	void capSplitsALine() {
		TicketType t = ga("fixed", "70", 50);
		t.setSaleUsed(48);
		SaleRules.Line l = SaleRules.line(t, 4, NOW);
		assertEquals(2, l.saleQty());
		assertEquals(new BigDecimal("860.00"), l.total());
		assertEquals(new BigDecimal("140.00"), l.savings());
		t.setSaleUsed(50);
		assertFalse(SaleRules.active(t, NOW));
	}

	@Test
	void biggerDiscountWins() {
		assertTrue(SaleRules.promoWins(new BigDecimal("70"), new BigDecimal("100")));
		assertFalse(SaleRules.promoWins(new BigDecimal("70"), new BigDecimal("50")));
		assertFalse(SaleRules.promoWins(new BigDecimal("70"), new BigDecimal("70")));
	}

	@Test
	void oneMessagePerWeek() {
		assertTrue(SaleRules.canNotify(null, NOW));
		assertFalse(SaleRules.canNotify(NOW.minusDays(6), NOW));
		assertTrue(SaleRules.canNotify(NOW.minusDays(7), NOW));
	}

	@Test
	void validation() {
		BigDecimal p = new BigDecimal("250");
		assertDoesNotThrow(() -> SaleRules.validate(p, "percent", new BigDecimal("30"), NOW, NOW.plusDays(3), null, NOW));
		assertThrows(ApiException.class, () -> SaleRules.validate(p, "percent", new BigDecimal("95"), NOW, NOW.plusDays(3), null, NOW));
		assertThrows(ApiException.class, () -> SaleRules.validate(p, "fixed", new BigDecimal("250"), NOW, NOW.plusDays(3), null, NOW));
		assertThrows(ApiException.class, () -> SaleRules.validate(p, "fixed", new BigDecimal("50"), NOW, NOW.minusHours(1), null, NOW));
		assertThrows(ApiException.class, () -> SaleRules.validate(p, "fixed", new BigDecimal("50"), NOW, NOW.plusDays(61), null, NOW));
		assertThrows(ApiException.class, () -> SaleRules.validate(BigDecimal.ZERO, "fixed", new BigDecimal("50"), NOW, NOW.plusDays(1), null, NOW));
		assertThrows(ApiException.class, () -> SaleRules.validate(p, "fixed", new BigDecimal("50"), NOW, NOW.plusDays(1), 0, NOW));
	}
}
