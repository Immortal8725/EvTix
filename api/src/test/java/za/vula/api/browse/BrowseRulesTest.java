package za.vula.api.browse;

import static org.junit.jupiter.api.Assertions.*;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import org.junit.jupiter.api.Test;
import za.vula.api.common.GeoRadius;
import za.vula.api.domain.Event;
import za.vula.api.domain.TicketType;

class BrowseRulesTest {
	static final ZoneOffset SAST = ZoneOffset.ofHours(2);

	static OffsetDateTime sa(int y, int m, int d, int h, int min) {
		return OffsetDateTime.of(y, m, d, h, min, 0, 0, SAST).withOffsetSameInstant(ZoneOffset.UTC);
	}

	static TicketType tt(String price, boolean student, boolean active) {
		TicketType t = new TicketType();
		t.setPrice(new BigDecimal(price));
		t.setStudentOnly(student);
		t.setActive(active);
		return t;
	}

	@Test
	void tonightRunsUntilFourAmSaTime() {
		// Thu 29 Oct 2026 18:30 SAST = 16:30 UTC
		var now = sa(2026, 10, 29, 18, 30);
		var w = BrowseRules.window("tonight", null, null, now);
		assertEquals(now, w.start());
		assertEquals(sa(2026, 10, 30, 4, 0).toInstant(), w.end().toInstant());
		assertTrue(w.contains(sa(2026, 10, 29, 23, 0)));
		assertTrue(w.contains(sa(2026, 10, 30, 1, 0)));
		assertFalse(w.contains(sa(2026, 10, 30, 20, 0)));
		// 23:30 UTC is already 01:30 the next day in SA: tonight ends 04:00 that morning, not a day later.
		var late = OffsetDateTime.of(2026, 10, 29, 23, 30, 0, 0, ZoneOffset.UTC);
		assertEquals(sa(2026, 10, 30, 4, 0).toInstant(), BrowseRules.window("tonight", null, null, late).end().toInstant());
	}

	@Test
	void weekendIsFridayEveningToSundayNight() {
		var thu = sa(2026, 10, 29, 10, 0);
		var w = BrowseRules.window("weekend", null, null, thu);
		assertEquals(sa(2026, 10, 30, 17, 0).toInstant(), w.start().toInstant());
		assertEquals(sa(2026, 11, 2, 0, 0).toInstant(), w.end().toInstant());
		var sat = sa(2026, 10, 31, 12, 0);
		var w2 = BrowseRules.window("weekend", null, null, sat);
		assertEquals(sat, w2.start());
		assertEquals(sa(2026, 11, 2, 0, 0).toInstant(), w2.end().toInstant());
		assertTrue(w2.contains(sa(2026, 11, 1, 23, 59)));
		assertFalse(w2.contains(sa(2026, 11, 2, 0, 0)));
	}

	@Test
	void customDatesAreInclusiveSaDays() {
		var now = sa(2026, 10, 29, 9, 0);
		var w = BrowseRules.window(null, LocalDate.of(2026, 11, 6), LocalDate.of(2026, 11, 7), now);
		assertEquals(sa(2026, 11, 6, 0, 0).toInstant(), w.start().toInstant());
		assertEquals(sa(2026, 11, 8, 0, 0).toInstant(), w.end().toInstant());
		// A past start date never shows finished events.
		var past = BrowseRules.window(null, LocalDate.of(2026, 10, 1), null, now);
		assertEquals(now, past.start());
		assertNull(past.end());
	}

	@Test
	void priceFreeAndRange() {
		var free = List.of(tt("0", false, true), tt("150", false, true));
		assertTrue(BrowseRules.isFree(free));
		assertEquals(0, BrowseRules.fromPrice(free).signum());
		var paid = List.of(tt("80", false, true), tt("0", false, false));
		assertFalse(BrowseRules.isFree(paid), "inactive free ticket does not count");
		assertTrue(BrowseRules.inPriceRange(paid, new BigDecimal("50"), new BigDecimal("100")));
		assertFalse(BrowseRules.inPriceRange(paid, new BigDecimal("100"), null));
		assertFalse(BrowseRules.inPriceRange(List.of(), null, new BigDecimal("100")));
		assertTrue(BrowseRules.inPriceRange(List.of(), null, null));
	}

	@Test
	void studentsAndCampus() {
		Event e = new Event();
		e.setCampus("TUT Soshanguve");
		assertFalse(BrowseRules.forStudents(e, List.of(tt("50", false, true))));
		assertTrue(BrowseRules.forStudents(e, List.of(tt("30", true, true))));
		e.setStudentGated(true);
		assertTrue(BrowseRules.forStudents(e, List.of()));
		assertTrue(BrowseRules.onCampus(e, "tut soshanguve "));
		assertFalse(BrowseRules.onCampus(e, "Wits"));
		assertTrue(BrowseRules.onCampus(e, null));
		assertFalse(BrowseRules.onCampus(new Event(), "Wits"));
	}

	@Test
	void geoRadiusSnapsAndFilters() {
		assertEquals(5, BrowseRules.snapRadius(3.0));
		assertEquals(25, BrowseRules.snapRadius(20.0));
		assertEquals(50, BrowseRules.snapRadius(500.0));
		assertEquals(10, BrowseRules.snapRadius(null));
		double lat = -25.7479, lng = 28.2293; // Pretoria CBD
		var box = GeoRadius.box(lat, lng, 25);
		assertNotNull(GeoRadius.within(new BigDecimal("-25.7545"), new BigDecimal("28.2314"), lat, lng, 25, box)); // Hatfield
		assertNull(GeoRadius.within(new BigDecimal("-26.2041"), new BigDecimal("28.0473"), lat, lng, 25, box)); // Joburg
	}

	@Test
	void pageSizeIsCapped() {
		assertEquals(24, BrowseRules.pageSize(null));
		assertEquals(48, BrowseRules.pageSize(1000));
		assertEquals(12, BrowseRules.pageSize(12));
	}
}
