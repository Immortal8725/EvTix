package za.vula.api.campus;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import za.vula.api.domain.Event;
import za.vula.api.domain.User;
import za.vula.api.repo.EventInterestRepo;
import za.vula.api.repo.EventRepo;
import za.vula.api.service.CatalogService;

class EventMapTest {
	private static final OffsetDateTime NOW = OffsetDateTime.parse("2026-12-02T10:00:00+02:00");

	@Test
	void pinnedPointIsExactAndNeverMoved() {
		var p = EventMapRules.place(new BigDecimal("-25.753235"), new BigDecimal("28.222933"), "Pretoria", "ZA");
		assertEquals(EventMapRules.EXACT, p.precision());
		assertEquals(-25.753235, p.lat(), 1e-9);
		assertEquals(28.222933, p.lng(), 1e-9);
	}

	@Test
	void noPointFallsBackToTheCityCentreOnly() {
		var p = EventMapRules.place(null, null, "Pretoria", "ZA");
		assertEquals(EventMapRules.CITY, p.precision());
		assertEquals(-25.7479, p.lat(), 1e-9);
		var tshwane = EventMapRules.place(null, null, " TSHWANE ", null);
		assertEquals(EventMapRules.CITY, tshwane.precision());
		assertEquals(p.lat(), tshwane.lat());
	}

	@Test
	void unknownCityIsLeftOffRatherThanGuessed() {
		var p = EventMapRules.place(null, null, "Nowhereville", "ZA");
		assertEquals(EventMapRules.UNMAPPED, p.precision());
		assertFalse(p.onMap());
		assertNull(p.lat());
		assertNull(EventMapRules.place(null, null, "", "ZA").lat());
	}

	@Test
	void badOrFarAwayPointsAreNotTrustedForASouthAfricanEvent() {
		var zero = EventMapRules.place(BigDecimal.ZERO, BigDecimal.ZERO, "Durban", "ZA");
		assertEquals(EventMapRules.CITY, zero.precision());
		var london = EventMapRules.place(new BigDecimal("51.5"), new BigDecimal("-0.12"), "Cape Town", "ZA");
		assertEquals(EventMapRules.CITY, london.precision());
		assertEquals(-33.9249, london.lat(), 1e-9);
		var half = EventMapRules.place(new BigDecimal("-25.7"), null, "Unknown", "ZA");
		assertEquals(EventMapRules.UNMAPPED, half.precision());
	}

	@Test
	void upcomingKeepsRunningEventsAndDropsEndedOnes() {
		assertTrue(EventMapRules.upcoming(NOW.plusDays(1), NOW.plusDays(1).plusHours(3), NOW));
		assertTrue(EventMapRules.upcoming(NOW.minusDays(1), NOW.plusHours(2), NOW));
		assertFalse(EventMapRules.upcoming(NOW.minusDays(2), NOW.minusDays(1), NOW));
		assertTrue(EventMapRules.upcoming(NOW.plusHours(1), null, NOW));
		assertFalse(EventMapRules.upcoming(NOW.minusHours(1), null, NOW));
	}

	private static Event event(String slug, String city, BigDecimal lat, BigDecimal lng, long startDays, boolean gated,
			String campus) {
		Event e = new Event();
		e.setId(UUID.randomUUID());
		e.setSlug(slug);
		e.setTitle(slug);
		e.setCity(city);
		e.setCountry("ZA");
		e.setVenueName("Venue " + slug);
		e.setCategory("music");
		e.setListingType("external");
		e.setLat(lat);
		e.setLng(lng);
		e.setStartDateTime(NOW.plusDays(startDays));
		e.setEndDateTime(NOW.plusDays(startDays).plusHours(3));
		e.setStatus("published");
		e.setStudentGated(gated);
		e.setCampus(campus);
		return e;
	}

	private CatalogService service(List<Event> rows, List<Object[]> interest) {
		EventRepo events = mock(EventRepo.class);
		when(events.findByStatusAndStartDateTimeGreaterThanEqualOrderByStartDateTimeAsc(eq0("published"), any()))
				.thenReturn(rows);
		EventInterestRepo interests = mock(EventInterestRepo.class);
		when(interests.countByEventIds(any())).thenReturn(interest);
		return new CatalogService(mock(za.vula.api.repo.OrganizerRepo.class), events,
				mock(za.vula.api.repo.TicketTypeRepo.class), mock(za.vula.api.repo.UserRepo.class),
				mock(za.vula.api.repo.StaffRepo.class), mock(za.vula.api.repo.PayoutRepo.class), null, null,
				mock(za.vula.api.service.GeoNoticeService.class), interests, mock(za.vula.api.service.GrowthService.class),
				mock(za.vula.api.repo.TicketRepo.class), mock(za.vula.api.repo.OrganizerFollowRepo.class),
				mock(za.vula.api.seo.IndexNowPinger.class));
	}

	private static String eq0(String s) {
		return org.mockito.ArgumentMatchers.eq(s);
	}

	@SuppressWarnings("unchecked")
	@Test
	void mapListsEveryUpcomingEventAcrossCitiesAndCountsHowTheyWerePlaced() {
		Event pinned = event("pinned", "Cape Town", new BigDecimal("-33.9"), new BigDecimal("18.42"), 3, false, null);
		Event noPoint = event("no-point", "Pretoria", null, null, 2, false, null);
		Event unknown = event("unknown-town", "Nowhereville", null, null, 5, false, null);
		Event ended = event("ended", "Pretoria", null, null, -3, false, null);
		Event cancelled = event("cancelled", "Pretoria", null, null, 4, false, null);
		cancelled.setCancelledAt(NOW.minusDays(1));
		Event foreign = event("nairobi", "Nairobi", new BigDecimal("-1.29"), new BigDecimal("36.82"), 4, false, null);
		foreign.setCountry("KE");
		CatalogService svc = service(List.of(ended, noPoint, pinned, unknown, cancelled, foreign),
				List.<Object[]>of(new Object[] { pinned.getId(), 7L }));
		Map<String, Object> out = svc.mapSpots(null, NOW);
		List<Map<String, Object>> spots = (List<Map<String, Object>>) out.get("spots");
		assertEquals(2, spots.size());
		assertEquals(3, out.get("total"));
		assertEquals(1, out.get("exact"));
		assertEquals(1, out.get("approximate"));
		assertEquals(1, out.get("unmapped"));
		Map<String, Object> first = spots.stream().filter(s -> s.get("slug").equals("pinned")).findFirst().orElseThrow();
		assertEquals("exact", first.get("precision"));
		assertEquals(7, first.get("interestedCount"));
		Map<String, Object> second = spots.stream().filter(s -> s.get("slug").equals("no-point")).findFirst().orElseThrow();
		assertEquals("city", second.get("precision"));
		assertEquals(0, second.get("interestedCount"));
		assertEquals(-25.7479, (Double) second.get("lat"), 1e-9);
		// no person is named anywhere in a row; "interested" is only the viewer's own yes/no
		for (Map<String, Object> s : spots) {
			assertFalse(s.containsKey("organizer"));
			assertFalse(s.containsKey("userIds"));
			assertEquals(false, s.get("interested"));
			assertEquals("external", s.get("admission"));
		}
	}

	@SuppressWarnings("unchecked")
	@Test
	void campusOnlyEventsStayHiddenFromViewersWhoAreNotVerifiedForThatCampus() {
		Event open = event("open", "Soweto", null, null, 1, false, null);
		Event gated = event("gated", "Soweto", null, null, 1, true, "Wits");
		CatalogService svc = service(List.of(open, gated), List.of());
		var anon = (List<Map<String, Object>>) svc.mapSpots(null, NOW).get("spots");
		assertEquals(List.of("open"), anon.stream().map(s -> s.get("slug")).toList());
		User other = new User();
		other.setCampusVerified(true);
		other.setCampus("UCT");
		var otherSpots = (List<Map<String, Object>>) svc.mapSpots(other, NOW).get("spots");
		assertEquals(1, otherSpots.size());
		User student = new User();
		student.setCampusVerified(true);
		student.setCampus("Wits");
		var mine = (List<Map<String, Object>>) svc.mapSpots(student, NOW).get("spots");
		assertEquals(2, mine.size());
	}

	@Test
	void centroidsAreSouthAfrican() {
		for (String c : List.of("Johannesburg", "Pretoria", "Cape Town", "Durban", "Soweto", "Gqeberha", "Bloemfontein")) {
			double[] p = CityCentroids.lookup(c);
			assertNotNull(p, c);
			assertTrue(EventMapRules.insideSouthAfrica(p[0], p[1]), c);
		}
		assertNull(CityCentroids.lookup("Lagos"));
		assertNull(CityCentroids.lookup(null));
		assertArrayEquals(CityCentroids.lookup("pretoria"), CityCentroids.lookup("Tshwane"));
	}
}
