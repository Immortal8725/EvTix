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

/** VULA3 rotating codes: fresh codes scan, stale or screenshotted ones do not, and a transfer kills the old phone. */
class RotatingQrTest {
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

	String rotating(long step) {
		String key = QrKeys.ticketKey(MASTER, eventA.toString(), ticketA.getId().toString(), ticketA.getQrSeed());
		return QrKeys.rotatingPayload(key, ticketA.getId().toString(), eventA.toString(), step);
	}

	long now() {
		return QrKeys.step(java.time.Instant.now());
	}

	@Test
	void sharedTestVectorMatchesJsAndPython() {
		String ek = "2caf3e4cabbc72a982eb010ecb5d7c296781ee17e9b3d9116631446737273748";
		String t = "22222222-2222-4222-8222-222222222222";
		String e = "11111111-1111-4111-8111-111111111111";
		String tk = QrKeys.ticketKeyFromEventKey(ek, t, "seed-abc");
		assertEquals("a6367d13eb796f096d5042adf5770e514ac161a1933066870a3e986836363026", tk);
		assertEquals("VULA3." + t + "|" + e + "|58000000.fe7c07324599fb02c17ee6107dec547b", QrKeys.rotatingPayload(tk, t, e, 58000000L));
	}

	@Test
	void freshRotatingCodeScansIn() {
		ticketA.setRotatingQr(true);
		Map<String, Object> res = service.validate(scanner(eventA), rotating(now()), "Main", "qr");
		assertEquals(Boolean.TRUE, res.get("valid"), String.valueOf(res));
	}

	@Test
	void smallClockDriftIsForgiven() {
		assertEquals(Boolean.TRUE, service.validate(scanner(eventA), rotating(now() - 2), "Main", "qr").get("valid"));
	}

	@Test
	void screenshotFromMinutesAgoIsRefused() {
		Map<String, Object> res = service.validate(scanner(eventA), rotating(now() - 6), "Main", "qr");
		assertEquals(Boolean.FALSE, res.get("valid"));
		assertTrue(String.valueOf(res.get("message")).contains("Expired"));
	}

	@Test
	void staticCodeIsRefusedOnceTicketRotates() {
		ticketA.setRotatingQr(true);
		String old = Util.qrPayload(ticketA.getId().toString(), eventA.toString(), "seed-a", window(), MASTER);
		Map<String, Object> res = service.validate(scanner(eventA), old, "Main", "qr");
		assertEquals(Boolean.FALSE, res.get("valid"));
		assertTrue(String.valueOf(res.get("message")).contains("screenshot"));
	}

	@Test
	void staticCodeStillScansForTicketsThatNeverRotated() {
		String old = Util.qrPayload(ticketA.getId().toString(), eventA.toString(), "seed-a", window(), MASTER);
		assertEquals(Boolean.TRUE, service.validate(scanner(eventA), old, "Main", "qr").get("valid"));
	}

	@Test
	void transferChangesSeedSoTheOldPhoneFails() {
		String fromOldPhone = rotating(now());
		ticketA.setQrSeed("seed-after-transfer");
		Map<String, Object> res = service.validate(scanner(eventA), fromOldPhone, "Main", "qr");
		assertEquals(Boolean.FALSE, res.get("valid"));
	}

	@Test
	void forgedSignatureFails() {
		String qr = rotating(now());
		String forged = qr.substring(0, qr.length() - 4) + "0000";
		assertEquals(Boolean.FALSE, service.validate(scanner(eventA), forged, "Main", "qr").get("valid"));
	}

	@Test
	void cacheTellsGatesWhichTicketsRotate() {
		ticketA.setRotatingQr(true);
		Map<String, Object> cache = service.cache(scanner(eventA), eventA);
		assertEquals(QrKeys.STEP_SECONDS, cache.get("rotateSeconds"));
		@SuppressWarnings("unchecked")
		List<Map<String, Object>> rows = (List<Map<String, Object>>) cache.get("tickets");
		assertEquals(Boolean.TRUE, rows.get(0).get("rotatingQr"));
	}
}
