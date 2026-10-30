package za.vula.api.organiser;

import static org.junit.jupiter.api.Assertions.*;

import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import za.vula.api.common.ApiException;

class VenueRulesTest {
	private static Map<String, Object> section(String name, String kind, int rows, int seats) {
		List<Map<String, Object>> r = new java.util.ArrayList<>();
		for (int i = 1; i <= rows; i++) {
			r.add(Map.of("label", kind.equals("tables") ? String.valueOf(i) : String.valueOf((char) ('A' + i - 1)), "seats", seats));
		}
		return Map.of("name", name, "price", 450, "layout", Map.of("x", 50, "y", 50, "kind", kind), "rows", r);
	}

	@Test
	void galaTablesAreCountedAndKept() {
		VenueRules.Plan p = VenueRules.plan(Map.of("sections", List.of(section("Tables", "tables", 20, 10)), "stage", Map.of("label", "Dance floor")));
		assertEquals(200, p.seats());
		assertTrue(p.json().contains("\"kind\":\"tables\""));
		assertTrue(p.json().contains("Dance floor"));
	}

	@Test
	void refusesBadPlans() {
		assertThrows(ApiException.class, () -> VenueRules.plan(Map.of("sections", List.of())));
		assertThrows(ApiException.class, () -> VenueRules.plan(Map.of("sections", List.of(section("T", "tables", 2, 17)))));
		assertThrows(ApiException.class, () -> VenueRules.plan(Map.of("sections", List.of(section("Big", "rows", 26, 80)))));
		assertThrows(ApiException.class, () -> VenueRules.plan(Map.of("sections", List.of(section("X", "booths", 1, 4)))));
		assertThrows(ApiException.class, () -> VenueRules.text(" ", 10, "Venue name", true));
	}

	@Test
	void seatLabelsAndTableOrder() {
		assertEquals("Table 7, seat 3", SeatPlan.seatLabel("tables", "7", 3));
		assertEquals("B7", SeatPlan.seatLabel("rows", "B", 7));
		assertTrue(SeatPlan.compareRows("tables", "2", "10") < 0);
		assertTrue(SeatPlan.compareRows("rows", "B", "A") > 0);
		assertEquals("rows", SeatPlan.kindOf(null));
		assertEquals("tables", SeatPlan.kindOf(SeatPlan.layout(Map.of("kind", "tables", "aisles", List.of(3)))));
		assertFalse(SeatPlan.layout(Map.of("kind", "tables", "aisles", List.of(3))).contains("3]"));
	}
}
