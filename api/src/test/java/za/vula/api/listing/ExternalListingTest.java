package za.vula.api.listing;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import za.vula.api.common.ApiException;
import za.vula.api.domain.Event;
import za.vula.api.domain.TicketType;
import za.vula.api.domain.User;
import za.vula.api.repo.EventRepo;
import za.vula.api.repo.OrganizerRepo;
import za.vula.api.repo.TicketTypeRepo;
import za.vula.api.service.CatalogService;
import za.vula.api.service.GeoNoticeService;
import za.vula.api.service.GrowthService;

class ExternalListingTest {
	@Test
	void dropInsAreNotExternalAndCannotEnterTheSalesFlow() {
		Event activity = new Event();
		activity.setListingType(ExternalListing.type("drop_in"));
		assertTrue(ExternalListing.isDropIn(activity));
		assertFalse(ExternalListing.isExternal(activity));
		var ex = assertThrows(ApiException.class, () -> ExternalListing.requireSoldOnAzantix(activity));
		assertTrue(ex.getMessage().contains("Tickets are not required"));
	}

	@Test
	void onlyHttpsLinksToARealHost() {
		assertEquals("https://www.ticketpro.co.za/portal/web/index.php/event/123",
				ExternalListing.url(" https://www.ticketpro.co.za/portal/web/index.php/event/123 "));
		for (String bad : List.of("javascript:alert(1)", "http://quicket.co.za/e/1", "data:text/html,hi", "https://localhost/x",
				"//quicket.co.za", "https://user:pw@quicket.co.za/", "https://quicket.co.za/a b", "ftp://x.co.za", "JaVaScRiPt:alert(1)")) {
			assertThrows(ApiException.class, () -> ExternalListing.url(bad), bad);
		}
		assertNull(ExternalListing.url("  "));
	}

	@Test
	void typeAndLabel() {
		assertEquals("azantix", ExternalListing.type(null));
		assertEquals("external", ExternalListing.type(" External "));
		assertThrows(ApiException.class, () -> ExternalListing.type("resale"));
		Event e = new Event();
		assertEquals(ExternalListing.DEFAULT_LABEL, ExternalListing.labelOrDefault(e));
		e.setExternalTicketLabel(ExternalListing.label("  Tickets   on Ticketpro "));
		assertEquals("Tickets on Ticketpro", ExternalListing.labelOrDefault(e));
		assertThrows(ApiException.class, () -> ExternalListing.label("x".repeat(81)));
	}

	@Test
	void checkoutIsRefusedForExternalListings() {
		Event e = new Event();
		ExternalListing.requireSoldOnAzantix(e);
		e.setListingType("external");
		ApiException ex = assertThrows(ApiException.class, () -> ExternalListing.requireSoldOnAzantix(e));
		assertEquals(400, ex.getStatus().value());
	}

	@Test
	void dropInPublishesWithoutTicketsOrSaleAlertsAndCannotBeConverted() {
		Event e = basics();
		e.setListingType("drop_in");
		e.setRepeatRule("weekly");
		Fixture f = fixture(e);
		assertEquals("published", f.svc().publish(admin(), e.getId()).getStatus());
		assertEquals(List.of(), f.svc().eventView(e, false).get("ticketTypes"));
		assertEquals("drop_in", f.svc().eventView(e, false).get("listingType"));
		verifyNoInteractions(f.city(), f.growth());
		assertThrows(ApiException.class, () -> f.svc().updateEvent(admin(), e.getId(),
				Map.of("ticketTypes", List.of(Map.of("name", "GA", "price", 100, "quantityTotal", 10)))));
		assertThrows(ApiException.class, () -> f.svc().updateEvent(admin(), e.getId(), Map.of("listingType", "azantix")));
	}

	private record Fixture(CatalogService svc, EventRepo events, TicketTypeRepo types, GeoNoticeService city, GrowthService growth) {
	}

	private Fixture fixture(Event e) {
		EventRepo events = mock(EventRepo.class);
		TicketTypeRepo types = mock(TicketTypeRepo.class);
		GeoNoticeService city = mock(GeoNoticeService.class);
		GrowthService growth = mock(GrowthService.class);
		OrganizerRepo organizers = mock(OrganizerRepo.class);
		when(organizers.findByUserId(any())).thenReturn(Optional.empty());
		when(events.findById(e.getId())).thenReturn(Optional.of(e));
		when(events.save(any(Event.class))).thenAnswer(i -> i.getArgument(0));
		when(types.findByEventIdAndActiveTrueOrderBySortOrderAsc(any())).thenReturn(List.of());
		CatalogService svc = new CatalogService(organizers, events, types, mock(za.vula.api.repo.UserRepo.class),
				mock(za.vula.api.repo.StaffRepo.class), mock(za.vula.api.repo.PayoutRepo.class), null, null, city,
				mock(za.vula.api.repo.EventInterestRepo.class), growth, mock(za.vula.api.repo.TicketRepo.class),
				mock(za.vula.api.repo.OrganizerFollowRepo.class), mock(za.vula.api.seo.IndexNowPinger.class));
		return new Fixture(svc, events, types, city, growth);
	}

	private static Event basics() {
		Event e = new Event();
		e.setId(UUID.randomUUID());
		e.setOrganizerId(UUID.randomUUID());
		e.setTitle("Bulls v Stormers");
		e.setDescription("URC derby at Loftus.");
		e.setCategory("sports");
		e.setStartDateTime(OffsetDateTime.now().plusDays(10));
		e.setEndDateTime(OffsetDateTime.now().plusDays(10).plusHours(2));
		e.setVenueName("Loftus Versfeld");
		e.setVenueAddress("Kirkness St, Arcadia");
		e.setCity("Pretoria");
		return e;
	}

	private static User admin() {
		User u = new User();
		u.setId(UUID.randomUUID());
		u.grantRole("admin");
		u.setRole("admin");
		return u;
	}

	@Test
	void externalListingPublishesWithoutTicketTypesAndSendsNoAlerts() {
		Event e = basics();
		e.setListingType("external");
		e.setExternalTicketUrl("https://www.ticketpro.co.za/");
		Fixture f = fixture(e);
		Event out = f.svc().publish(admin(), e.getId());
		assertEquals("published", out.getStatus());
		verifyNoInteractions(f.city(), f.growth());
	}

	@Test
	void externalListingNeedsTheLinkAndEveryBasic() {
		Event e = basics();
		e.setListingType("external");
		Fixture f = fixture(e);
		assertEquals("Add the official ticket link before publishing",
				assertThrows(ApiException.class, () -> f.svc().publish(admin(), e.getId())).getMessage());
		e.setExternalTicketUrl("https://www.ticketpro.co.za/");
		e.setVenueAddress(" ");
		assertEquals("Add the event's venue address",
				assertThrows(ApiException.class, () -> f.svc().publish(admin(), e.getId())).getMessage());
	}

	@Test
	void azantixListingStillNeedsATicketType() {
		Event e = basics();
		Fixture f = fixture(e);
		assertEquals("Add at least one ticket type before publishing",
				assertThrows(ApiException.class, () -> f.svc().publish(admin(), e.getId())).getMessage());
	}

	@Test
	void publicJsonCarriesTheSellerLinkAndNoAzantixPrices() {
		Event e = basics();
		e.setListingType("external");
		e.setExternalTicketUrl("https://www.ticketpro.co.za/");
		e.setExternalTicketLabel("Tickets on Ticketpro");
		Fixture f = fixture(e);
		TicketType stray = new TicketType();
		stray.setId(UUID.randomUUID());
		stray.setEventId(e.getId());
		stray.setName("GA");
		stray.setPrice(java.math.BigDecimal.TEN);
		when(f.types().findByEventIdInAndActiveTrueOrderBySortOrderAsc(any())).thenReturn(List.of(stray));
		Map<String, Object> view = f.svc().eventView(e, false);
		assertEquals("external", view.get("listingType"));
		assertEquals("https://www.ticketpro.co.za/", view.get("externalTicketUrl"));
		assertEquals("Tickets on Ticketpro", view.get("externalTicketLabel"));
		assertEquals(List.of(), view.get("ticketTypes"));
	}

	@Test
	void editRejectsBadLinksAndMissingLinks() {
		Event e = basics();
		Fixture f = fixture(e);
		when(f.types().findByEventIdOrderBySortOrderAsc(any())).thenReturn(List.of());
		assertThrows(ApiException.class, () -> f.svc().updateEvent(admin(), e.getId(),
				Map.of("listingType", "external", "externalTicketUrl", "javascript:alert(1)")));
		Event e2 = basics();
		Fixture f2 = fixture(e2);
		assertEquals("Add the official ticket link that starts with https://",
				assertThrows(ApiException.class, () -> f2.svc().updateEvent(admin(), e2.getId(), Map.of("listingType", "external"))).getMessage());
	}

	@Test
	void switchingToExternalIsRefusedOnceTicketsAreSold() {
		Event e = basics();
		Fixture f = fixture(e);
		TicketType sold = new TicketType();
		sold.setEventId(e.getId());
		sold.setQuantitySold(3);
		when(f.types().findByEventIdOrderBySortOrderAsc(e.getId())).thenReturn(List.of(sold));
		ApiException ex = assertThrows(ApiException.class, () -> f.svc().updateEvent(admin(), e.getId(),
				Map.of("listingType", "external", "externalTicketUrl", "https://www.quicket.co.za/events/1")));
		assertEquals(409, ex.getStatus().value());
	}

	@Test
	void switchingAnUnsoldPublishedEventRetiresItsTicketTypesQuietly() {
		Event e = basics();
		e.setStatus("published");
		Fixture f = fixture(e);
		TicketType unsold = new TicketType();
		unsold.setEventId(e.getId());
		when(f.types().findByEventIdOrderBySortOrderAsc(e.getId())).thenReturn(List.of(unsold));
		Event out = f.svc().updateEvent(admin(), e.getId(),
				Map.of("listingType", "external", "externalTicketUrl", "https://www.quicket.co.za/events/1", "externalTicketLabel", "Tickets on Quicket"));
		assertEquals("external", out.getListingType());
		assertFalse(unsold.isActive());
		assertFalse(out.isSoldOut());
		verifyNoInteractions(f.city());
	}

	@Test
	void externalListingCannotTakeAzantixTicketTypes() {
		Event e = basics();
		e.setListingType("external");
		e.setExternalTicketUrl("https://www.ticketpro.co.za/");
		Fixture f = fixture(e);
		assertThrows(ApiException.class, () -> f.svc().updateEvent(admin(), e.getId(),
				Map.of("ticketTypes", List.of(Map.of("name", "GA", "price", 100, "quantityTotal", 10)))));
	}
}
