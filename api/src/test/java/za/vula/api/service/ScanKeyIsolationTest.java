package za.vula.api.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import za.vula.api.common.QrKeys;
import za.vula.api.common.Util;
import za.vula.api.config.VulaProperties;
import za.vula.api.domain.Event;
import za.vula.api.domain.Ticket;
import za.vula.api.domain.TicketType;
import za.vula.api.domain.User;
import za.vula.api.events.DomainEvents;
import za.vula.api.repo.EventRepo;
import za.vula.api.repo.OrderRepo;
import za.vula.api.repo.OrganizerRepo;
import za.vula.api.repo.PayoutRepo;
import za.vula.api.repo.RevokedQrRepo;
import za.vula.api.repo.ScanLogRepo;
import za.vula.api.repo.StaffRepo;
import za.vula.api.repo.TicketRepo;
import za.vula.api.repo.TicketTypeRepo;
import za.vula.api.security.AuthUser;

/** A gate's offline cache only carries its own event's key, and that key cannot admit anyone to another event. */
class ScanKeyIsolationTest {
	static final String MASTER = "azantix-test-master-secret-0123456789";
	final UUID eventA = UUID.randomUUID();
	final UUID eventB = UUID.randomUUID();
	final Ticket ticketA = new Ticket();
	TicketRepo tickets;
	EventRepo events;
	ScanService service;
	String legacyUntil = "";

	@BeforeEach
	void setUp() {
		tickets = mock(TicketRepo.class);
		events = mock(EventRepo.class);
		TicketTypeRepo types = mock(TicketTypeRepo.class);
		AuthService auth = mock(AuthService.class);
		ticketA.setId(UUID.randomUUID());
		ticketA.setEventId(eventA);
		ticketA.setUserId(UUID.randomUUID());
		ticketA.setTicketTypeId(UUID.randomUUID());
		ticketA.setQrSeed("seed-a");
		ticketA.setBookingReference("VLATEST1");
		Event a = new Event();
		a.setId(eventA);
		a.setStartDateTime(OffsetDateTime.now().minusHours(1));
		Event b = new Event();
		b.setId(eventB);
		when(events.findById(eventA)).thenReturn(Optional.of(a));
		when(events.findById(eventB)).thenReturn(Optional.of(b));
		when(tickets.findById(ticketA.getId())).thenReturn(Optional.of(ticketA));
		when(tickets.findByEventIdAndStatus(eventA, "valid")).thenReturn(List.of(ticketA));
		when(tickets.findByEventIdAndStatus(any(), any())).thenAnswer(inv ->
				eventA.equals(inv.getArgument(0)) && "valid".equals(inv.getArgument(1)) ? List.of(ticketA) : List.of());
		User holder = new User();
		holder.setFirstName("Thabo");
		when(auth.require(any())).thenReturn(holder);
		TicketType tt = new TicketType();
		tt.setName("General Admission");
		when(types.findById(any())).thenReturn(Optional.of(tt));
		service = new ScanService(tickets, types, events, mock(ScanLogRepo.class), mock(StaffRepo.class),
				mock(OrderRepo.class), mock(OrganizerRepo.class), mock(PayoutRepo.class), props(),
				auth, mock(DomainEvents.class), mock(RevokedQrRepo.class));
	}

	VulaProperties props() {
		return new VulaProperties(false, new VulaProperties.Jwt("x", 24, 30),
				new VulaProperties.Qr(MASTER, 4, legacyUntil), null, null, null, null, null, null, null, null,
				null, null, "test");
	}

	AuthUser scanner(UUID event) {
		return new AuthUser(UUID.randomUUID(), "scanner", "0820000001", null, event, "Main");
	}

	int window() {
		return Util.qrWindow(OffsetDateTime.now(), 4);
	}

	@Test
	void cacheHandsOutOnlyTheEventKeyNeverTheMaster() {
		Map<String, Object> cache = service.cache(scanner(eventA), eventA);
		assertFalse(cache.containsKey("hmacSecret"));
		assertFalse(cache.toString().contains(MASTER));
		assertEquals(QrKeys.eventKey(MASTER, eventA), cache.get("eventKey"));
		assertEquals("VULA2", cache.get("keyVersion"));
	}

	@Test
	void genuineCodeForTheEventScansIn() {
		String qr = Util.qrPayload(ticketA.getId().toString(), eventA.toString(), "seed-a", window(), MASTER);
		Map<String, Object> res = service.validate(scanner(eventA), qr, "Main", "qr");
		assertEquals(Boolean.TRUE, res.get("valid"), String.valueOf(res));
	}

	@Test
	void stolenKeyFromAnotherEventCannotForgeATicket() {
		String stolenB = (String) service.cache(scanner(eventB), eventB).get("eventKey");
		String data = QrKeys.data(ticketA.getId().toString(), eventA.toString(), "seed-a", window());
		String forged = QrKeys.PREFIX + data + "." + Util.hmacSha256(stolenB, data);
		Map<String, Object> res = service.validate(scanner(eventA), forged, "Main", "qr");
		assertNotEquals(Boolean.TRUE, res.get("valid"));
		assertEquals("Tampered QR", res.get("message"));
	}

	String legacyCode() {
		String data = QrKeys.data(ticketA.getId().toString(), eventA.toString(), "seed-a", window());
		return QrKeys.LEGACY_PREFIX + data + "." + Util.hmacSha256(MASTER, data);
	}

	@Test
	void oldMasterSignedCodesAreRejectedByDefault() {
		assertEquals("Tampered QR", service.validate(scanner(eventA), legacyCode(), "Main", "qr").get("message"));
	}

	@Test
	void oldMasterSignedCodesScanDuringAnExplicitRolloutWindow() {
		legacyUntil = OffsetDateTime.now().plusHours(8).toInstant().toString();
		setUp();
		Map<String, Object> ok = service.validate(scanner(eventA), legacyCode(), "Main", "qr");
		assertEquals(Boolean.TRUE, ok.get("valid"), String.valueOf(ok));

		legacyUntil = OffsetDateTime.now().minusMinutes(1).toInstant().toString();
		setUp();
		assertEquals("Tampered QR", service.validate(scanner(eventA), legacyCode(), "Main", "qr").get("message"));
	}

	@Test
	void parserAcceptsBothVersionsAndRejectsJunk() {
		String id = UUID.randomUUID().toString();
		assertFalse(ScanService.parse("VULA2." + id + "|" + id + "|s|1.abc").legacy());
		assertTrue(ScanService.parse("VULA1." + id + "|" + id + "|s|1.abc").legacy());
		org.junit.jupiter.api.Assertions.assertThrows(za.vula.api.common.ApiException.class,
				() -> ScanService.parse("VULA3." + id + "|" + id + "|s|1.abc"));
		org.junit.jupiter.api.Assertions.assertThrows(za.vula.api.common.ApiException.class,
				() -> ScanService.parse("VULA2.not-a-uuid|x|s|1.abc"));
	}

}
