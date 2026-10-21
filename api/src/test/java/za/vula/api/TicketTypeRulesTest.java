package za.vula.api;

import static org.junit.jupiter.api.Assertions.*;

import java.math.BigDecimal;
import java.util.HashMap;
import java.util.Map;
import org.junit.jupiter.api.Test;
import za.vula.api.common.ApiException;
import za.vula.api.domain.TicketType;
import za.vula.api.service.TicketTypeRules;

class TicketTypeRulesTest {
	private static Map<String, Object> body(Object... kv) {
		Map<String, Object> m = new HashMap<>();
		for (int i = 0; i < kv.length; i += 2) m.put((String) kv[i], kv[i + 1]);
		return m;
	}

	@Test
	void appliesTheFullStandard() {
		TicketType tt = new TicketType();
		TicketTypeRules.apply(tt, body("name", " VIP ", "price", "600", "quantity", 40, "description", "Lounge", "maxPerOrder", 4, "studentOnly", true), false);
		assertEquals("VIP", tt.getName());
		assertEquals(new BigDecimal("600"), tt.getPrice());
		assertEquals(40, tt.getQuantityAvailable());
		assertEquals("Lounge", tt.getDescription());
		assertEquals(4, tt.getMaxPerOrder());
		assertTrue(tt.isStudentOnly());
		assertTrue(tt.isActive());
	}

	@Test
	void freeTicketsAreAllowed() {
		TicketType tt = new TicketType();
		TicketTypeRules.apply(tt, body("name", "Free", "price", 0, "quantity", 10), false);
		assertEquals(0, tt.getPrice().signum());
		assertEquals(10, tt.getMaxPerOrder());
	}

	@Test
	void rejectsBadValues() {
		assertThrows(ApiException.class, () -> TicketTypeRules.apply(new TicketType(), body("name", "", "price", 1, "quantity", 1), false));
		assertThrows(ApiException.class, () -> TicketTypeRules.apply(new TicketType(), body("name", "A", "price", -1, "quantity", 1), false));
		assertThrows(ApiException.class, () -> TicketTypeRules.apply(new TicketType(), body("name", "A", "price", 1, "quantity", 0), false));
		assertThrows(ApiException.class, () -> TicketTypeRules.apply(new TicketType(), body("name", "A", "price", 1, "quantity", 1, "maxPerOrder", 0), false));
	}

	@Test
	void cannotShrinkBelowSold() {
		TicketType tt = new TicketType();
		tt.setQuantitySold(30);
		assertThrows(ApiException.class, () -> TicketTypeRules.apply(tt, body("name", "GA", "price", 100, "quantity", 20), true));
	}

	@Test
	void removeTakesAnExistingTicketOffSaleWithoutTouchingIt() {
		TicketType tt = new TicketType();
		tt.setName("Early Bird");
		tt.setQuantitySold(5);
		TicketTypeRules.apply(tt, body("active", false), true);
		assertFalse(tt.isActive());
		assertEquals("Early Bird", tt.getName());
		assertEquals(5, tt.getQuantitySold());
	}
}
