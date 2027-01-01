package za.vula.api.service;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

import java.time.OffsetDateTime;
import java.util.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import za.vula.api.common.ApiException;
import za.vula.api.domain.*;
import za.vula.api.repo.*;

class EventOptionalFieldsTest {
	EventRepo events = mock(EventRepo.class);
	TicketTypeRepo types = mock(TicketTypeRepo.class);
	OrganizerRepo organizers = mock(OrganizerRepo.class);
	CatalogService svc;
	User user = new User();

	@BeforeEach
	void setUp() {
		user.setId(UUID.randomUUID());
		Organizer o = new Organizer();
		o.setId(UUID.randomUUID());
		o.setStatus("approved");
		when(organizers.findByUserId(any())).thenReturn(Optional.of(o));
		when(events.save(any(Event.class))).thenAnswer(i -> {
			Event e = i.getArgument(0);
			if (e.getId() == null) e.setId(UUID.randomUUID());
			when(events.findById(e.getId())).thenReturn(Optional.of(e));
			return e;
		});
		when(types.findByEventIdAndActiveTrueOrderBySortOrderAsc(any())).thenReturn(List.of());
		svc = new CatalogService(organizers, events, types, mock(UserRepo.class), mock(StaffRepo.class), mock(PayoutRepo.class),
				null, null, mock(GeoNoticeService.class), mock(EventInterestRepo.class), mock(GrowthService.class),
				mock(TicketRepo.class), mock(OrganizerFollowRepo.class), mock(za.vula.api.seo.IndexNowPinger.class));
	}

	Map<String, Object> body() {
		Map<String, Object> b = new HashMap<>();
		b.put("title", "Crazy day");
		b.put("description", "A day out");
		b.put("category", "music");
		b.put("venueName", "Hall");
		b.put("venueAddress", "1 Main St");
		b.put("city", "Pretoria");
		OffsetDateTime start = OffsetDateTime.now().plusDays(10);
		b.put("startDateTime", start.toString());
		b.put("endDateTime", start.plusHours(3).toString());
		b.put("audience", "everyone");
		b.put("ticketTypes", List.of(
				Map.of("name", "General", "price", 150, "quantity", 100),
				Map.of("name", "Vup", "price", 250, "quantity", 50)));
		return b;
	}

	@Test
	void everyoneEventWithBlankCampusIsCreated() {
		Map<String, Object> b = body();
		b.put("campus", "");
		Event e = svc.createEvent(user, b);
		assertEquals("Crazy day", e.getTitle());
		assertFalse(e.isStudentGated());
		assertNull(e.getCampus());
	}

	@Test
	void everyoneEventWithoutCampusIsCreated() {
		assertNull(svc.createEvent(user, body()).getCampus());
	}

	@Test
	void blankOptionalFieldsBecomeNull() {
		Map<String, Object> b = body();
		for (String k : List.of("campus", "community", "venueSlug", "ageRestriction", "refundPolicy", "bannerImageUrl", "activity")) b.put(k, "  ");
		Event e = svc.createEvent(user, b);
		assertNull(e.getCampus());
		assertNull(e.getCommunity());
		assertNull(e.getVenueSlug());
		assertNull(e.getAgeRestriction());
		assertNull(e.getRefundPolicy());
		assertNull(e.getBannerImageUrl());
		assertNull(e.getActivity());
	}

	@Test
	void campusEventWithoutCampusGetsFriendlyError() {
		for (String campus : Arrays.asList(null, "", "   ")) {
			Map<String, Object> b = body();
			b.put("audience", "campus");
			if (campus != null) b.put("campus", campus);
			ApiException ex = assertThrows(ApiException.class, () -> svc.createEvent(user, b));
			assertEquals("Pick the campus for a students-only event", ex.getMessage());
		}
	}

	@Test
	void campusEventCanSwitchToEveryoneAndRequiredTitleStillFails() {
		Map<String, Object> b = body();
		b.put("audience", "campus");
		b.put("campus", "TUT");
		Event e = svc.createEvent(user, b);
		assertTrue(e.isStudentGated());
		assertEquals("TUT", e.getCampus());

		ApiException missing = assertThrows(ApiException.class, () -> svc.updateEvent(user, e.getId(), Map.of("campus", "")));
		assertEquals("Pick the campus for a students-only event", missing.getMessage());

		Event e2 = svc.createEvent(user, b);
		Event updated = svc.updateEvent(user, e2.getId(), Map.of("audience", "everyone"));
		assertFalse(updated.isStudentGated());
		assertNull(updated.getCampus());

		Map<String, Object> noTitle = body();
		noTitle.put("title", "");
		assertEquals("title is required", assertThrows(ApiException.class, () -> svc.createEvent(user, noTitle)).getMessage());
	}
}
